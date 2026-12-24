/**
 * Casi d'uso del backup (RF-BAK-01…05, ADR-06, ADR-17, docs/09-architettura.md §9).
 * Qui solo dati e cifratura: dove finisce il file (condivisione, Drive) lo decide chi chiama.
 */
import {
  countRows,
  readSnapshot,
  replaceWithSnapshot,
  SnapshotIntegrityError,
  type SnapshotTables,
} from '../data/backup/snapshot';
import { insertBackupLog, lastOffDeviceBackup } from '../data/repositories/backupLog';
import { backupFileName, backupHealth, type BackupHealth } from '../domain/backup';
import { vaultReferences } from '../data/repositories/documents';
import {
  bytesSource,
  decodeKbak,
  encodeKbak,
  KbakError,
  readKbakHead,
  readKbakHeader,
  type BackupBlob,
  type ByteSource,
  type KbakErrorCode,
  type KbakHeader,
} from '../infra/backup/kbak';
import type { KdfParams, RandomBytes } from '../infra/security/crypto';
import { isVaultName, type Vault } from '../infra/documents/vault';
import type { AppContext } from './context';
import { removeOrphanFiles } from './documents';

export interface BackupKey {
  key: Uint8Array;
  salt: Uint8Array;
  kdf: KdfParams;
  keyGeneration: number;
}

export interface BackupDeps {
  /** Chiave del backup derivata dal codice e conservata nel secure storage (RNF-BAK-10). */
  backupKey: () => Promise<BackupKey | null>;
  random: RandomBytes;
  schemaVersion: number;
  appVersion: string;
  vault: Vault;
}

/**
 * Schema più vecchio i cui backup si ripristinano così come sono: dalla versione 1 le tabelle che
 * vanno nel backup (`BACKUP_TABLES`) non sono cambiate. Le migrazioni 2 e 3 hanno solo aggiunto e
 * poi tolto `external_appointment` (i convenzionati ora non stanno nel database). Va alzato con la
 * prima migrazione che modifica una tabella del backup.
 */
export const OLDEST_RESTORABLE_SCHEMA = 1;

export type BackupKind = 'manual' | 'auto' | 'pre_restore' | 'pre_migration' | 'pre_reset';
export type BackupDestination = 'file' | 'drive' | 'local';

export interface CreatedBackup {
  /** Intestazione e manifesto cifrato: la parte iniziale del file. */
  bytes: Uint8Array;
  /** File dei documenti che seguono, già cifrati, da copiare in quest'ordine. */
  blobs: BackupBlob[];
  /** Dimensione totale del file. */
  sizeBytes: number;
  documents: number;
  /** File citati dal database ma non più presenti: il backup si fa comunque, senza. */
  missingFiles: number;
  fileName: string;
  counts: Record<string, number>;
  keyGeneration: number;
}

/** Crea il file `.kbak` dai dati attuali (snapshot coerente in una transazione, §9.2). */
export async function createBackup(ctx: AppContext, deps: BackupDeps): Promise<CreatedBackup> {
  const key = await deps.backupKey();
  if (!key) throw new Error('backup_key_missing');
  const now = ctx.now();
  const tables = readSnapshot(ctx.db);
  const counts = countRows(tables);
  const blobs: BackupBlob[] = [];
  let missingFiles = 0;
  for (const ref of vaultReferences(ctx.db)) {
    const size = await deps.vault.storage.size(ref.file);
    if (size === null) missingFiles++;
    else blobs.push({ ...ref, size });
  }
  const bytes = encodeKbak(
    {
      schemaVersion: deps.schemaVersion,
      appVersion: deps.appVersion,
      createdAt: now.toISOString(),
      counts,
      tables,
      blobs,
    },
    key,
    deps.random,
  );
  return {
    bytes,
    blobs,
    sizeBytes: bytes.length + blobs.reduce((n, b) => n + b.size, 0),
    documents: counts.document,
    missingFiles,
    fileName: backupFileName(now),
    counts,
    keyGeneration: key.keyGeneration,
  };
}

export type BackupSink = (bytes: Uint8Array) => Promise<void>;

/** Scrive il file completo un pezzo alla volta: in memoria c'è al massimo un documento. */
export async function writeBackup(
  backup: CreatedBackup,
  vault: Vault,
  sink: BackupSink,
): Promise<void> {
  await sink(backup.bytes);
  for (const blob of backup.blobs) {
    const data = await vault.storage.read(blob.file);
    // Dimensioni diverse sposterebbero tutti i documenti successivi.
    if (data.length !== blob.size) throw new Error('blob_size_changed');
    await sink(data);
  }
}

/** Registra l'esito di un backup (dopo che il file è stato salvato o condiviso). */
export function logBackup(
  ctx: AppContext,
  backup: Pick<CreatedBackup, 'sizeBytes' | 'documents' | 'keyGeneration'> | null,
  info: {
    kind: BackupKind;
    destination: BackupDestination;
    schemaVersion: number;
    ok: boolean;
    errorCode?: string;
  },
): void {
  insertBackupLog(ctx.db, {
    id: ctx.newId(),
    createdAt: ctx.now().toISOString(),
    kind: info.kind,
    destination: info.destination,
    schemaVersion: info.schemaVersion,
    sizeBytes: backup?.sizeBytes ?? null,
    documentsCount: backup?.documents ?? null,
    keyGeneration: backup?.keyGeneration ?? 0,
    status: info.ok ? 'ok' : 'failed',
    errorCode: info.errorCode ?? null,
  });
}

export function backupStatus(ctx: AppContext): { health: BackupHealth; lastAt: string | null } {
  const last = lastOffDeviceBackup(ctx.db);
  return { health: backupHealth(last?.createdAt, ctx.now()), lastAt: last?.createdAt ?? null };
}

export type InspectResult = { ok: true; header: KbakHeader } | { ok: false; code: KbakErrorCode };

const toSource = (input: Uint8Array | ByteSource) =>
  input instanceof Uint8Array ? bytesSource(input) : input;

/** Legge l'intestazione in chiaro per mostrare data e versione prima di chiedere il codice. */
export async function inspectBackup(
  input: Uint8Array | ByteSource,
  schemaVersion: number,
): Promise<InspectResult> {
  try {
    return { ok: true, header: readKbakHeader(await readKbakHead(toSource(input)), schemaVersion) };
  } catch (e) {
    if (e instanceof KbakError) return { ok: false, code: e.code };
    throw e;
  }
}

export type RestoreResult =
  | { ok: true; counts: Record<string, number>; safetyBackup: CreatedBackup }
  | { ok: false; code: KbakErrorCode | 'integrity_failed' | 'schema_older' | 'safety_failed' };

/**
 * Ripristino (§9.4): decifra con il codice del backup, copia i documenti nel vault verificandone
 * l'hash, salva un backup di sicurezza dei dati attuali (`saveSafety`) e sostituisce le righe in
 * un'unica transazione. I file hanno nomi casuali, quindi quelli vecchi e nuovi convivono finché la
 * transazione non decide quali restano: se qualcosa fallisce, i dati attuali sono come prima.
 */
export async function restoreBackup(
  ctx: AppContext,
  deps: BackupDeps,
  input: Uint8Array | ByteSource,
  code: string,
  saveSafety: (backup: CreatedBackup) => Promise<void> = async () => {},
): Promise<RestoreResult> {
  const source = toSource(input);
  let manifest;
  let offset;
  try {
    const bytes = await readKbakHead(source);
    offset = bytes.length;
    manifest = await decodeKbak(bytes, code, deps.schemaVersion);
  } catch (e) {
    if (e instanceof KbakError) return { ok: false, code: e.code };
    throw e;
  }
  // Un backup di uno schema più vecchio di OLDEST_RESTORABLE_SCHEMA andrà migrato in un DB
  // temporaneo (§9.4 punto 3); quelli da lì in poi hanno le stesse tabelle di backup di oggi.
  if (manifest.schemaVersion < OLDEST_RESTORABLE_SCHEMA) return { ok: false, code: 'schema_older' };

  const failed = async (code: Extract<RestoreResult, { ok: false }>['code']) => {
    await removeOrphanFiles(ctx, deps.vault);
    return { ok: false as const, code };
  };
  for (const blob of manifest.blobs) {
    const data = await source.read(offset, blob.size);
    if (data.length !== blob.size) return failed('truncated');
    if (!isVaultName(blob.file)) return failed('checksum_mismatch');
    if (blob.sha256 && (await deps.vault.cipher.sha256(data)) !== blob.sha256)
      return failed('checksum_mismatch');
    await deps.vault.storage.write(blob.file, data);
    offset += blob.size;
  }

  const safetyBackup = await createBackup(ctx, deps);
  try {
    await saveSafety(safetyBackup);
  } catch {
    // Senza una copia dei dati attuali non si sostituisce nulla.
    return failed('safety_failed');
  }
  try {
    replaceWithSnapshot(ctx.db, manifest.tables as SnapshotTables);
  } catch (e) {
    if (e instanceof SnapshotIntegrityError) return failed('integrity_failed');
    throw e;
  }
  logBackup(ctx, safetyBackup, {
    kind: 'pre_restore',
    destination: 'local',
    schemaVersion: deps.schemaVersion,
    ok: true,
  });
  await removeOrphanFiles(ctx, deps.vault);
  return { ok: true, counts: manifest.counts, safetyBackup };
}
