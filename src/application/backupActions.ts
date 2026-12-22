/**
 * Backup su file per l'interfaccia: collega i casi d'uso puri (backup.ts) a chiave, file e
 * condivisione del dispositivo. "Scarica backup" e importazione da file (RF-BAK-04, RF-BAK-05).
 */
import Constants from 'expo-constants';

import { migrations } from '../data/db';
import { latestVersion } from '../data/migrator';
import type { ByteSource } from '../infra/backup/kbak';
import { nativeVaultCipher } from '../infra/documents/vaultCipher';
import { deviceVaultStorage } from '../infra/documents/vaultStorage';
import { pickBackupFile, saveLocalSafetyCopy, shareBackupFile } from '../infra/files/backupFiles';
import { secureRandomBytes } from '../infra/platform/random';
import {
  createBackup,
  inspectBackup,
  logBackup,
  restoreBackup,
  writeBackup,
  type BackupDeps,
  type BackupSink,
  type CreatedBackup,
  type InspectResult,
  type RestoreResult,
} from './backup';
import { appContext, notifyAllChanged, notifyChanged } from './runtime';
import { security, session } from './session';

export const SCHEMA_VERSION = latestVersion(migrations);

/** Dipendenze del backup sul dispositivo (anche per il backup su Drive). */
export function backupDeps(): BackupDeps {
  return {
    backupKey: () => security.backupKey(),
    random: secureRandomBytes,
    schemaVersion: SCHEMA_VERSION,
    appVersion: Constants.expoConfig?.version ?? '0.0.0',
    vault: { storage: deviceVaultStorage, cipher: nativeVaultCipher },
  };
}

const writer = (backup: CreatedBackup) => (sink: BackupSink) =>
  writeBackup(backup, backupDeps().vault, sink);

/** Crea il backup e apre la condivisione (o lo scarica, nell'anteprima web). */
export async function exportBackupToFile(): Promise<{
  ok: boolean;
  fileName: string;
  missingFiles: number;
}> {
  const ctx = appContext();
  const backup = await createBackup(ctx, backupDeps());
  let ok = false;
  try {
    ok = await session.duringExternalActivity(() =>
      shareBackupFile(writer(backup), backup.fileName),
    );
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
  return { ok, fileName: backup.fileName, missingFiles: backup.missingFiles };
}

export type PickedBackupFile =
  | {
      ok: true;
      name: string;
      source: ByteSource;
      /** Da chiamare quando il file non serve più: cancella la copia in cache. */
      release: () => void;
      header: Extract<InspectResult, { ok: true }>['header'];
    }
  | { ok: false; code: Extract<InspectResult, { ok: false }>['code'] | 'cancelled' };

export async function pickBackupToRestore(): Promise<PickedBackupFile> {
  const picked = await session.duringExternalActivity(pickBackupFile);
  if (!picked) return { ok: false, code: 'cancelled' };
  const inspected = await inspectBackup(picked.source, SCHEMA_VERSION);
  if (!inspected.ok) {
    picked.release();
    return { ok: false, code: inspected.code };
  }
  return { ok: true, ...picked, header: inspected.header };
}

/**
 * Ripristina dal file scelto con il codice con cui era stato creato. Il backup di sicurezza dei
 * dati sostituiti viene salvato in locale; dove non si può (anteprima web) viene scaricato.
 */
export async function restoreFromFile(source: ByteSource, code: string): Promise<RestoreResult> {
  const result = await restoreBackup(appContext(), backupDeps(), source, code, async (safety) => {
    const name = safety.fileName.replace('kinesis-backup', 'kinesis-prima-del-ripristino');
    if (!(await saveLocalSafetyCopy(writer(safety), name, safety.sizeBytes)))
      await shareBackupFile(writer(safety), name);
  });
  if (result.ok) notifyAllChanged();
  return result;
}
