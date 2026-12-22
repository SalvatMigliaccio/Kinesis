/**
 * Backup su Google Drive (C-12, C-13, ADR-11): collegamento manuale dell'account, "Salva su Google
 * Drive" e ripristino dall'elenco dei backup su Drive. Nessun salvataggio automatico.
 * Il file è lo stesso `.kbak` cifrato del backup su file: Google non può leggerlo.
 */
import { createStore } from 'zustand/vanilla';

import { backupsToPrune } from '../domain/backup';
import {
  deleteFile,
  downloadBackupFile,
  DriveError,
  ensureBackupFolder,
  listBackupFiles,
  uploadBackupFile,
  type DriveBackupFile,
  type DriveClient,
} from '../infra/cloud/driveApi';
import {
  currentGoogleAccount,
  googleAccessToken,
  googleAccountAvailable,
  GoogleAccountError,
  signInToGoogle,
  signOutOfGoogle,
} from '../infra/cloud/googleAccount';
import { receiveBackupFile } from '../infra/files/backupFiles';
import { createBackup, inspectBackup, logBackup, writeBackup } from './backup';
import { backupDeps, SCHEMA_VERSION, type PickedBackupFile } from './backupActions';
import { appContext, notifyChanged } from './runtime';
import { session } from './session';

export type { DriveBackupFile } from '../infra/cloud/driveApi';

export interface DriveState {
  /** `unavailable`: anteprima web; `unknown`: non ancora controllato. */
  status: 'unavailable' | 'unknown' | 'disconnected' | 'connected';
  email: string | null;
}

export const driveStore = createStore<DriveState>(() => ({
  status: googleAccountAvailable ? 'unknown' : 'unavailable',
  email: null,
}));

export type DriveErrorCode =
  | 'not_connected'
  | 'auth'
  | 'quota'
  | 'network'
  | 'size_mismatch'
  | 'not_found'
  | 'disk_full'
  | 'developer_error'
  | 'play_services'
  | 'scope_denied'
  | 'not_configured'
  | 'generic';

function errorCode(e: unknown): DriveErrorCode {
  if (e instanceof DriveError) return e.code === 'http' ? 'generic' : e.code;
  if (e instanceof GoogleAccountError) {
    if (e.code === 'in_progress' || e.code === 'unknown') return 'generic';
    return e.code;
  }
  if (e instanceof Error && e.message === 'disk_full') return 'disk_full';
  return 'generic';
}

const setAccount = (email: string | null) =>
  driveStore.setState({ status: email ? 'connected' : 'disconnected', email });

const client: DriveClient = {
  token: (previous) => googleAccessToken(previous),
  fetch: (...args) => fetch(...args),
};

/** Controlla in silenzio se c'è un account collegato (all'apertura delle impostazioni). */
export async function refreshDriveAccount(): Promise<void> {
  if (!googleAccountAvailable) return;
  try {
    setAccount(await currentGoogleAccount());
  } catch {
    // Senza rete non si sa: resta lo stato precedente.
  }
}

export type DriveResult<T> = ({ ok: true } & T) | { ok: false; code: DriveErrorCode };

export async function connectDrive(): Promise<
  DriveResult<{ email: string }> | { ok: false; code: 'cancelled' }
> {
  try {
    const email = await session.duringExternalActivity(signInToGoogle);
    if (!email) return { ok: false, code: 'cancelled' };
    setAccount(email);
    return { ok: true, email };
  } catch (e) {
    return { ok: false, code: errorCode(e) };
  }
}

export async function disconnectDrive(): Promise<void> {
  await signOutOfGoogle();
  setAccount(null);
}

function requireConnected(): DriveErrorCode | null {
  return driveStore.getState().status === 'connected' ? null : 'not_connected';
}

export type Progress = (done: number, total: number) => void;

/**
 * "Salva su Google Drive": crea il backup, lo carica nella cartella "Kinesis Backup" e poi
 * elimina i più vecchi oltre i 10 più recenti. Se il caricamento non va a buon fine, su Drive non
 * resta un file incompleto (Drive lo crea solo alla fine) e l'esito viene registrato.
 */
export async function saveBackupToDrive(
  onProgress?: Progress,
): Promise<DriveResult<{ fileName: string; missingFiles: number }>> {
  const notConnected = requireConnected();
  if (notConnected) return { ok: false, code: notConnected };
  const ctx = appContext();
  const deps = backupDeps();
  const backup = await createBackup(ctx, deps);
  let code: DriveErrorCode | null = null;
  try {
    const folderId = await ensureBackupFolder(client);
    await uploadBackupFile(client, {
      name: backup.fileName,
      folderId,
      size: backup.sizeBytes,
      write: (sink) => writeBackup(backup, deps.vault, sink),
      ...(onProgress ? { onProgress } : {}),
    });
  } catch (e) {
    code = errorCode(e);
  } finally {
    logBackup(ctx, backup, {
      kind: 'manual',
      destination: 'drive',
      schemaVersion: SCHEMA_VERSION,
      ok: code === null,
      ...(code ? { errorCode: code } : {}),
    });
    notifyChanged('backup_log');
  }
  if (code) return { ok: false, code };
  await pruneOldBackups();
  return { ok: true, fileName: backup.fileName, missingFiles: backup.missingFiles };
}

/** La pulizia non deve far fallire un backup riuscito: un errore qui si ignora. */
async function pruneOldBackups(): Promise<void> {
  try {
    for (const old of backupsToPrune(await listBackupFiles(client)))
      await deleteFile(client, old.id);
  } catch {
    // Si riproverà al prossimo salvataggio.
  }
}

export async function listDriveBackups(): Promise<DriveResult<{ files: DriveBackupFile[] }>> {
  const notConnected = requireConnected();
  if (notConnected) return { ok: false, code: notConnected };
  try {
    return { ok: true, files: await listBackupFiles(client) };
  } catch (e) {
    return { ok: false, code: errorCode(e) };
  }
}

/**
 * Scarica un backup da Drive nella cache e ne legge l'intestazione: il risultato si ripristina
 * con `restoreFromFile`, come un file scelto dal tablet.
 */
export async function downloadDriveBackup(
  file: DriveBackupFile,
  onProgress?: Progress,
): Promise<PickedBackupFile | { ok: false; code: DriveErrorCode }> {
  const notConnected = requireConnected();
  if (notConnected) return { ok: false, code: notConnected };
  let picked;
  try {
    picked = await receiveBackupFile(file.name, file.size, (sink) =>
      downloadBackupFile(client, file, sink, onProgress),
    );
  } catch (e) {
    return { ok: false, code: errorCode(e) };
  }
  const inspected = await inspectBackup(picked.source, SCHEMA_VERSION);
  if (!inspected.ok) {
    picked.release();
    return { ok: false, code: inspected.code };
  }
  return { ok: true, ...picked, header: inspected.header };
}
