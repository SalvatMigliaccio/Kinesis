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
import {
  decodeKbak,
  encodeKbak,
  KbakError,
  readKbakHeader,
  type KbakErrorCode,
  type KbakHeader,
} from '../infra/backup/kbak';
import type { KdfParams, RandomBytes } from '../infra/security/crypto';
import type { AppContext } from './context';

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
}

export type BackupKind = 'manual' | 'auto' | 'pre_restore' | 'pre_migration' | 'pre_reset';
export type BackupDestination = 'file' | 'drive' | 'local';

export interface CreatedBackup {
  bytes: Uint8Array;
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
  const bytes = encodeKbak(
    {
      schemaVersion: deps.schemaVersion,
      appVersion: deps.appVersion,
      createdAt: now.toISOString(),
      counts,
      tables,
      blobs: [],
    },
    key,
    deps.random,
  );
  return { bytes, fileName: backupFileName(now), counts, keyGeneration: key.keyGeneration };
}

/** Registra l'esito di un backup (dopo che il file è stato salvato o condiviso). */
export function logBackup(
  ctx: AppContext,
  backup: Pick<CreatedBackup, 'bytes' | 'keyGeneration'> | null,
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
    sizeBytes: backup?.bytes.length ?? null,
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

/** Legge l'intestazione in chiaro per mostrare data e versione prima di chiedere il codice. */
export function inspectBackup(bytes: Uint8Array, schemaVersion: number): InspectResult {
  try {
    return { ok: true, header: readKbakHeader(bytes, schemaVersion) };
  } catch (e) {
    if (e instanceof KbakError) return { ok: false, code: e.code };
    throw e;
  }
}

export type RestoreResult =
  | { ok: true; counts: Record<string, number>; safetyBackup: CreatedBackup }
  | { ok: false; code: KbakErrorCode | 'integrity_failed' | 'schema_older' };

/**
 * Ripristino (§9.4): decifra con il codice del backup, verifica, crea prima un backup di
 * sicurezza dei dati attuali (che chi chiama deve salvare) e sostituisce tutto in un'unica
 * transazione. Se qualcosa fallisce, i dati attuali restano come prima.
 */
export async function restoreBackup(
  ctx: AppContext,
  deps: BackupDeps,
  bytes: Uint8Array,
  code: string,
): Promise<RestoreResult> {
  let manifest;
  try {
    manifest = await decodeKbak(bytes, code, deps.schemaVersion);
  } catch (e) {
    if (e instanceof KbakError) return { ok: false, code: e.code };
    throw e;
  }
  // Un backup di uno schema precedente andrà migrato in un DB temporaneo (§9.4 punto 3): oggi
  // esiste un solo schema, quindi non può succedere; lo si rifiuta finché non serve davvero.
  if (manifest.schemaVersion < deps.schemaVersion) return { ok: false, code: 'schema_older' };

  const safetyBackup = await createBackup(ctx, deps);
  try {
    replaceWithSnapshot(ctx.db, manifest.tables as SnapshotTables);
  } catch (e) {
    if (e instanceof SnapshotIntegrityError) return { ok: false, code: 'integrity_failed' };
    throw e;
  }
  logBackup(ctx, safetyBackup, {
    kind: 'pre_restore',
    destination: 'local',
    schemaVersion: deps.schemaVersion,
    ok: true,
  });
  return { ok: true, counts: manifest.counts, safetyBackup };
}
