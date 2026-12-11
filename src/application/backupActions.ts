/**
 * Backup su file per l'interfaccia: collega i casi d'uso puri (backup.ts) a chiave, file e
 * condivisione del dispositivo. "Scarica backup" e importazione da file (RF-BAK-04, RF-BAK-05).
 */
import Constants from 'expo-constants';

import { migrations } from '../data/db';
import { latestVersion } from '../data/migrator';
import { pickBackupFile, saveLocalSafetyCopy, shareBackupFile } from '../infra/files/backupFiles';
import { secureRandomBytes } from '../infra/platform/random';
import {
  createBackup,
  inspectBackup,
  logBackup,
  restoreBackup,
  type BackupDeps,
  type InspectResult,
  type RestoreResult,
} from './backup';
import { appContext, notifyChanged } from './runtime';
import { security } from './session';

export const SCHEMA_VERSION = latestVersion(migrations);

function deps(): BackupDeps {
  return {
    backupKey: () => security.backupKey(),
    random: secureRandomBytes,
    schemaVersion: SCHEMA_VERSION,
    appVersion: Constants.expoConfig?.version ?? '0.0.0',
  };
}

/** Crea il backup e apre la condivisione (o lo scarica, nell'anteprima web). */
export async function exportBackupToFile(): Promise<{ ok: boolean; fileName?: string }> {
  const ctx = appContext();
  const backup = await createBackup(ctx, deps());
  let ok = false;
  try {
    ok = await shareBackupFile(backup.bytes, backup.fileName);
  } finally {
    logBackup(ctx, backup, {
      kind: 'manual',
      destination: 'file',
      schemaVersion: SCHEMA_VERSION,
      ok,
      ...(ok ? {} : { errorCode: 'share_unavailable' }),
    });
    notifyChanged('backup_log');
  }
  return { ok, fileName: backup.fileName };
}

export type PickedBackupFile =
  | {
      ok: true;
      name: string;
      bytes: Uint8Array;
      header: Extract<InspectResult, { ok: true }>['header'];
    }
  | { ok: false; code: Extract<InspectResult, { ok: false }>['code'] | 'cancelled' };

export async function pickBackupToRestore(): Promise<PickedBackupFile> {
  const picked = await pickBackupFile();
  if (!picked) return { ok: false, code: 'cancelled' };
  const inspected = inspectBackup(picked.bytes, SCHEMA_VERSION);
  return inspected.ok
    ? { ok: true, name: picked.name, bytes: picked.bytes, header: inspected.header }
    : { ok: false, code: inspected.code };
}

/**
 * Ripristina dal file scelto con il codice con cui era stato creato. Il backup di sicurezza dei
 * dati sostituiti viene salvato in locale; dove non si può (anteprima web) viene scaricato.
 */
export async function restoreFromFile(bytes: Uint8Array, code: string): Promise<RestoreResult> {
  const result = await restoreBackup(appContext(), deps(), bytes, code);
  if (result.ok) {
    const { bytes: safety, fileName } = result.safetyBackup;
    const name = fileName.replace('kinesis-backup', 'kinesis-prima-del-ripristino');
    if (!(await saveLocalSafetyCopy(safety, name))) await shareBackupFile(safety, name);
    notifyChanged('patient', 'treatment_type', 'setting', 'appointment', 'backup_log');
  }
  return result;
}
