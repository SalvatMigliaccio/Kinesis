/**
 * Google Drive REST v3 per i backup (ADR-11, C-12, C-13). Con l'ambito `drive.file` l'app vede
 * solo i file che ha creato lei: la cartella "Kinesis Backup" e i `.kbak` caricati.
 *
 * Il backup può superare 1 GB: si carica con il caricamento ripristinabile di Drive, a pezzi di
 * `CHUNK_BYTES`, e si scarica con richieste `Range`. In memoria c'è al più un pezzo (più il
 * documento in corso di scrittura). Niente server: le richieste partono dal tablet con il token
 * dell'utente.
 */

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FILE_MIME = 'application/octet-stream';
/** Drive vuole pezzi multipli di 256 KiB (tranne l'ultimo). */
export const CHUNK_BYTES = 32 * 256 * 1024; // 8 MiB
const MAX_RETRIES = 3;

/** Marcatori in `appProperties`, visibili solo all'app: trovano i file anche se rinominati. */
const TAG = 'kinesis';
const TAG_FOLDER = 'backup-folder';
const TAG_BACKUP = 'backup';

export const BACKUP_FOLDER_NAME = 'Kinesis Backup';

export type DriveErrorCode = 'auth' | 'quota' | 'network' | 'not_found' | 'size_mismatch' | 'http';

export class DriveError extends Error {
  constructor(
    readonly code: DriveErrorCode,
    readonly status?: number,
  ) {
    super(`drive_${code}${status ? `_${status}` : ''}`);
  }
}

export interface DriveClient {
  /** Token di accesso valido; `previous` è quello rifiutato (401), da scartare. */
  token: (previous?: string) => Promise<string>;
  fetch: typeof fetch;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  size: number;
  createdAt: string;
}

type Init = Omit<RequestInit, 'headers'> & { headers?: Record<string, string> };

/** Una richiesta con il token; un 401 si riprova una volta con un token nuovo. */
async function call(client: DriveClient, url: string, init: Init = {}): Promise<Response> {
  let token = await client.token();
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await client.fetch(url, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new DriveError('network');
    }
    if (res.status === 401 && attempt === 0) {
      token = await client.token(token);
      continue;
    }
    return res;
  }
}

async function fail(res: Response): Promise<never> {
  if (res.status === 401) throw new DriveError('auth', 401);
  if (res.status === 404) throw new DriveError('not_found', 404);
  if (res.status === 403) {
    const text = await res.text().catch(() => '');
    if (/storageQuotaExceeded|quotaExceeded/.test(text)) throw new DriveError('quota', 403);
    if (/insufficient|PERMISSION|forbidden/i.test(text)) throw new DriveError('auth', 403);
  }
  throw new DriveError('http', res.status);
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) await fail(res);
  return (await res.json()) as T;
}

const tagQuery = (value: string) =>
  `appProperties has { key='${TAG}' and value='${value}' } and trashed=false`;

/** Cartella dei backup: quella creata in passato dall'app, oppure una nuova. */
export async function ensureBackupFolder(client: DriveClient): Promise<string> {
  const q = encodeURIComponent(`${tagQuery(TAG_FOLDER)} and mimeType='${FOLDER_MIME}'`);
  const found = await json<{ files: { id: string }[] }>(
    await call(client, `${API}/files?q=${q}&spaces=drive&fields=files(id)&pageSize=1`),
  );
  const existing = found.files[0];
  if (existing) return existing.id;
  const created = await json<{ id: string }>(
    await call(client, `${API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        name: BACKUP_FOLDER_NAME,
        mimeType: FOLDER_MIME,
        appProperties: { [TAG]: TAG_FOLDER },
      }),
    }),
  );
  return created.id;
}

interface RawFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
}

const toBackupFile = (f: RawFile): DriveBackupFile => ({
  id: f.id,
  name: f.name,
  size: Number(f.size ?? 0),
  createdAt: f.createdTime,
});

/** Backup caricati dall'app, dal più recente; ovunque siano stati spostati nel Drive. */
export async function listBackupFiles(client: DriveClient): Promise<DriveBackupFile[]> {
  const q = encodeURIComponent(tagQuery(TAG_BACKUP));
  const files: DriveBackupFile[] = [];
  let pageToken: string | undefined;
  do {
    const page = await json<{ files: RawFile[]; nextPageToken?: string }>(
      await call(
        client,
        `${API}/files?q=${q}&spaces=drive&orderBy=createdTime desc&pageSize=100` +
          `&fields=nextPageToken,files(id,name,size,createdTime)` +
          (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''),
      ),
    );
    files.push(...page.files.map(toBackupFile));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

export async function deleteFile(client: DriveClient, id: string): Promise<void> {
  const res = await call(client, `${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) await fail(res);
}

/** Scrive il contenuto un pezzo alla volta (come `writeBackup`). */
export type WriteContent = (sink: (bytes: Uint8Array) => Promise<void>) => Promise<void>;

export interface UploadInput {
  name: string;
  folderId: string;
  size: number;
  write: WriteContent;
  onProgress?: (sentBytes: number, totalBytes: number) => void;
}

/** Byte già ricevuti da Drive secondo l'intestazione `Range: bytes=0-N`. */
function receivedFrom(res: Response): number {
  const m = /bytes=0-(\d+)/.exec(res.headers.get('Range') ?? '');
  return m ? Number(m[1]) + 1 : 0;
}

/**
 * Caricamento ripristinabile: apre la sessione, poi invia pezzi da `CHUNK_BYTES`. Se un pezzo
 * fallisce per la rete, chiede a Drive quanti byte ha ricevuto e riparte da lì (fino a
 * `MAX_RETRIES` volte). Alla fine controlla che la dimensione su Drive sia quella attesa.
 */
export async function uploadBackupFile(
  client: DriveClient,
  input: UploadInput,
): Promise<DriveBackupFile> {
  const { size } = input;
  const start = await call(
    client,
    `${UPLOAD}?uploadType=resumable&fields=id,name,size,createdTime`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': FILE_MIME,
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify({
        name: input.name,
        parents: [input.folderId],
        mimeType: FILE_MIME,
        appProperties: { [TAG]: TAG_BACKUP },
      }),
    },
  );
  if (!start.ok) await fail(start);
  const session = start.headers.get('Location');
  if (!session) throw new DriveError('http', start.status);

  let sent = 0;
  let result: DriveBackupFile | null = null;

  /** Invia `chunk`, che inizia al byte `sent`; ritorna quando Drive l'ha ricevuto tutto. */
  async function sendChunk(chunk: Uint8Array, last: boolean): Promise<void> {
    const chunkStart = sent;
    let retries = 0;
    while (sent < chunkStart + chunk.length || (last && !result)) {
      const part = chunk.subarray(sent - chunkStart);
      let res: Response;
      try {
        res = await call(client, session!, {
          method: 'PUT',
          redirect: 'manual',
          headers: {
            'Content-Type': FILE_MIME,
            'Content-Range':
              part.length > 0
                ? `bytes ${sent}-${sent + part.length - 1}/${size}`
                : `bytes */${size}`,
          },
          body: part as BodyInit,
        });
      } catch (e) {
        if (!(e instanceof DriveError) || e.code !== 'network' || ++retries > MAX_RETRIES) throw e;
        sent = await uploadStatus(client, session!, size, chunkStart);
        continue;
      }
      if (res.status === 308) {
        sent = Math.max(chunkStart, receivedFrom(res));
      } else if (res.ok) {
        result = toBackupFile((await res.json()) as RawFile);
        sent = size;
      } else if (res.status >= 500 && ++retries <= MAX_RETRIES) {
        sent = await uploadStatus(client, session!, size, chunkStart);
      } else {
        await fail(res);
      }
      input.onProgress?.(sent, size);
    }
  }

  let buffer: Uint8Array = new Uint8Array(0);
  await input.write(async (bytes) => {
    buffer = concat(buffer, bytes);
    while (buffer.length >= CHUNK_BYTES && sent + CHUNK_BYTES < size) {
      await sendChunk(buffer.subarray(0, CHUNK_BYTES), false);
      buffer = buffer.slice(CHUNK_BYTES);
    }
  });
  if (sent + buffer.length !== size) throw new DriveError('size_mismatch');
  await sendChunk(buffer, true);

  const uploaded = result as DriveBackupFile | null;
  if (!uploaded || uploaded.size !== size) {
    if (uploaded) await deleteFile(client, uploaded.id).catch(() => {});
    throw new DriveError('size_mismatch');
  }
  return uploaded;
}

/** Chiede a Drive quanti byte della sessione ha ricevuto (dopo un errore di rete). */
async function uploadStatus(
  client: DriveClient,
  session: string,
  size: number,
  floor: number,
): Promise<number> {
  const res = await call(client, session, {
    method: 'PUT',
    redirect: 'manual',
    headers: { 'Content-Range': `bytes */${size}` },
  });
  if (res.status === 308) return Math.max(floor, receivedFrom(res));
  if (res.ok) return size;
  return fail(res);
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b.slice();
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

/** Scarica il file a pezzi (`Range`), passando ogni pezzo a `sink` nell'ordine. */
export async function downloadBackupFile(
  client: DriveClient,
  file: Pick<DriveBackupFile, 'id' | 'size'>,
  sink: (bytes: Uint8Array) => Promise<void>,
  onProgress?: (receivedBytes: number, totalBytes: number) => void,
): Promise<void> {
  const url = `${API}/files/${encodeURIComponent(file.id)}?alt=media`;
  let received = 0;
  let retries = 0;
  while (received < file.size) {
    const end = Math.min(file.size, received + CHUNK_BYTES) - 1;
    let res: Response;
    try {
      res = await call(client, url, { headers: { Range: `bytes=${received}-${end}` } });
    } catch (e) {
      if (e instanceof DriveError && e.code === 'network' && ++retries <= MAX_RETRIES) continue;
      throw e;
    }
    if (!res.ok) {
      if (res.status >= 500 && ++retries <= MAX_RETRIES) continue;
      await fail(res);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    // Un server che ignora `Range` manda tutto il file: si tiene solo la parte richiesta.
    const part =
      res.status === 200 && bytes.length === file.size ? bytes.subarray(received, end + 1) : bytes;
    if (part.length === 0) throw new DriveError('size_mismatch');
    await sink(part);
    received += part.length;
    onProgress?.(received, file.size);
  }
}
