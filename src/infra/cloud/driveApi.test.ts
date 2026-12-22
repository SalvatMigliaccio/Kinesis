import { backupsToPrune } from '../../domain/backup';
import {
  CHUNK_BYTES,
  downloadBackupFile,
  DriveError,
  ensureBackupFolder,
  listBackupFiles,
  uploadBackupFile,
  type DriveClient,
} from './driveApi';

/** Risposta minima: solo ciò che usa driveApi. */
function reply(status: number, body: unknown = null, headers: Record<string, string> = {}) {
  const bytes =
    body instanceof Uint8Array
      ? body
      : new TextEncoder().encode(body === null ? '' : JSON.stringify(body));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (k: string) => headers[k] ?? null },
    json: async () => JSON.parse(new TextDecoder().decode(bytes)),
    text: async () => new TextDecoder().decode(bytes),
    arrayBuffer: async () => bytes.slice().buffer,
  } as unknown as Response;
}

interface FakeFile {
  id: string;
  name: string;
  mimeType: string;
  appProperties: Record<string, string>;
  createdTime: string;
  data: Uint8Array;
}

/** Drive finto: cartelle, caricamento ripristinabile, download con Range, token che scade. */
function fakeDrive(opts: { failPutOnce?: number; expireTokenOnce?: boolean } = {}) {
  const files: FakeFile[] = [];
  const sessions = new Map<
    string,
    { meta: Omit<FakeFile, 'data'>; size: number; got: Uint8Array[] }
  >();
  let n = 0;
  let puts = 0;
  let tokenVersion = 1;
  let expired = !!opts.expireTokenOnce;
  const tokens: (string | undefined)[] = [];
  const client: DriveClient = {
    token: async (previous) => {
      tokens.push(previous);
      if (previous) tokenVersion++;
      return `t${tokenVersion}`;
    },
    fetch: (async (url: string, init: RequestInit & { headers: Record<string, string> }) => {
      const h = init.headers;
      if (expired) {
        expired = false;
        return reply(401);
      }
      expect(h.Authorization).toBe(`Bearer t${tokenVersion}`);
      const method = init.method ?? 'GET';
      const u = new URL(url);
      if (u.pathname === '/drive/v3/files' && method === 'GET') {
        const q = u.searchParams.get('q') ?? '';
        const value = /value='([^']+)'/.exec(q)?.[1];
        const found = files
          .filter((f) => f.appProperties.kinesis === value)
          .sort((a, b) => b.createdTime.localeCompare(a.createdTime));
        return reply(200, {
          files: found.map((f) => ({
            id: f.id,
            name: f.name,
            size: String(f.data.length),
            createdTime: f.createdTime,
          })),
        });
      }
      if (u.pathname === '/drive/v3/files' && method === 'POST') {
        const meta = JSON.parse(init.body as string);
        const f = {
          ...meta,
          id: `id${++n}`,
          createdTime: new Date(n * 1000).toISOString(),
          data: new Uint8Array(),
        };
        files.push(f);
        return reply(200, { id: f.id });
      }
      if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
        const meta = JSON.parse(init.body as string);
        const id = `s${++n}`;
        sessions.set(id, {
          meta: { ...meta, id: `id${n}`, createdTime: new Date(n * 1000).toISOString() },
          size: Number(h['X-Upload-Content-Length']),
          got: [],
        });
        return reply(200, null, { Location: `https://upload.test/session/${id}` });
      }
      if (u.host === 'upload.test' && method === 'PUT') {
        expect(init.redirect).toBe('manual');
        const s = sessions.get(u.pathname.split('/').pop()!)!;
        const received = s.got.reduce((a, b) => a + b.length, 0);
        const range = h['Content-Range']!;
        const status = () => {
          const r = s.got.reduce((a, b) => a + b.length, 0);
          return r === s.size ? finish() : reply(308, null, r ? { Range: `bytes=0-${r - 1}` } : {});
        };
        const finish = () => {
          const data = new Uint8Array(s.size);
          let at = 0;
          for (const g of s.got) {
            data.set(g, at);
            at += g.length;
          }
          files.push({ ...s.meta, data });
          return reply(200, {
            id: s.meta.id,
            name: s.meta.name,
            size: String(s.size),
            createdTime: s.meta.createdTime,
          });
        };
        if (range.startsWith('bytes */')) return status();
        const m = /bytes (\d+)-(\d+)\/(\d+)/.exec(range)!;
        expect(Number(m[1])).toBe(received);
        const body = init.body as Uint8Array;
        expect(body.length).toBe(Number(m[2]) - Number(m[1]) + 1);
        puts++;
        if (opts.failPutOnce === puts) {
          // La rete cade dopo che Drive ha salvato i primi 256 KiB del pezzo.
          s.got.push(body.slice(0, 256 * 1024));
          throw new TypeError('Network request failed');
        }
        s.got.push(body.slice());
        return status();
      }
      const media = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
      if (media && method === 'GET') {
        const f = files.find((x) => x.id === media[1]);
        if (!f) return reply(404);
        const r = /bytes=(\d+)-(\d+)/.exec(h.Range ?? '')!;
        return reply(206, f.data.slice(Number(r[1]), Number(r[2]) + 1));
      }
      if (media && method === 'DELETE') {
        files.splice(
          files.findIndex((x) => x.id === media[1]),
          1,
        );
        return reply(204);
      }
      throw new Error(`richiesta inattesa ${method} ${url}`);
    }) as unknown as typeof fetch,
  };
  return { client, files, tokens, puts: () => puts };
}

function payload(size: number): Uint8Array {
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i++) out[i] = (i * 31 + 7) & 0xff;
  return out;
}

/** Simula `writeBackup`: pezzi di dimensioni irregolari. */
const writer = (data: Uint8Array) => async (sink: (b: Uint8Array) => Promise<void>) => {
  for (let at = 0, step = 1000; at < data.length; at += step, step = step * 3 + 17)
    await sink(data.subarray(at, Math.min(data.length, at + step)));
};

describe('driveApi', () => {
  it('crea la cartella una sola volta e la ritrova', async () => {
    const d = fakeDrive();
    const a = await ensureBackupFolder(d.client);
    const b = await ensureBackupFolder(d.client);
    expect(a).toBe(b);
    expect(d.files.filter((f) => f.mimeType === 'application/vnd.google-apps.folder')).toHaveLength(
      1,
    );
  });

  it('carica a pezzi da 8 MiB, scarica con Range e ritrova il file identico', async () => {
    const d = fakeDrive();
    const folderId = await ensureBackupFolder(d.client);
    const data = payload(CHUNK_BYTES * 2 + 12345);
    const progress: number[] = [];
    const up = await uploadBackupFile(d.client, {
      name: 'kinesis-backup-2026-12-22-1000.kbak',
      folderId,
      size: data.length,
      write: writer(data),
      onProgress: (sent) => progress.push(sent),
    });
    expect(d.puts()).toBe(3);
    expect(up.size).toBe(data.length);
    expect(progress.at(-1)).toBe(data.length);

    const list = await listBackupFiles(d.client);
    expect(list.map((f) => f.name)).toEqual(['kinesis-backup-2026-12-22-1000.kbak']);

    const parts: Uint8Array[] = [];
    await downloadBackupFile(d.client, up, async (b) => {
      parts.push(b);
    });
    const back = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      back.set(p, at);
      at += p.length;
    }
    expect(parts).toHaveLength(3);
    expect(back).toEqual(data);
  });

  it('dopo una caduta di rete riprende dal byte che Drive ha ricevuto', async () => {
    const d = fakeDrive({ failPutOnce: 2 });
    const folderId = await ensureBackupFolder(d.client);
    const data = payload(CHUNK_BYTES * 2 + 5);
    const up = await uploadBackupFile(d.client, {
      name: 'b.kbak',
      folderId,
      size: data.length,
      write: writer(data),
    });
    expect(d.files.find((f) => f.id === up.id)!.data).toEqual(data);
  });

  it('con un token scaduto ne chiede uno nuovo e ripete la richiesta', async () => {
    const d = fakeDrive({ expireTokenOnce: true });
    await ensureBackupFolder(d.client);
    expect(d.tokens).toEqual([undefined, 't1']);
  });

  it('il contenuto deve avere la dimensione dichiarata', async () => {
    const d = fakeDrive();
    const folderId = await ensureBackupFolder(d.client);
    const data = payload(1000);
    await expect(
      uploadBackupFile(d.client, { name: 'x.kbak', folderId, size: 1001, write: writer(data) }),
    ).rejects.toEqual(new DriveError('size_mismatch'));
  });

  it('Drive pieno e rete assente diventano errori riconoscibili', async () => {
    const quota: DriveClient = {
      token: async () => 't',
      fetch: (async () =>
        reply(403, {
          error: { errors: [{ reason: 'storageQuotaExceeded' }] },
        })) as unknown as typeof fetch,
    };
    await expect(listBackupFiles(quota)).rejects.toMatchObject({ code: 'quota' });
    const offline: DriveClient = {
      token: async () => 't',
      fetch: (async () => {
        throw new TypeError('Network request failed');
      }) as unknown as typeof fetch,
    };
    await expect(listBackupFiles(offline)).rejects.toMatchObject({ code: 'network' });
  });
});

describe('backupsToPrune', () => {
  it('tiene i 10 più recenti per data di creazione', () => {
    const files = Array.from({ length: 13 }, (_, i) => ({
      id: `f${i}`,
      createdAt: new Date(Date.UTC(2026, 11, 1 + ((i * 7) % 13))).toISOString(),
    }));
    const pruned = backupsToPrune(files);
    expect(pruned).toHaveLength(3);
    const oldestKept = Math.min(
      ...files.filter((f) => !pruned.includes(f)).map((f) => Date.parse(f.createdAt)),
    );
    for (const p of pruned) expect(Date.parse(p.createdAt)).toBeLessThan(oldestKept);
    expect(backupsToPrune(files.slice(0, 4))).toEqual([]);
  });
});
