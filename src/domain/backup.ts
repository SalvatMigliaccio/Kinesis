/** Regole del backup indipendenti da file e rete (RF-BAK-03, RF-IMP-08, RNF-BAK). */

export type BackupHealth = 'never' | 'ok' | 'due' | 'overdue';

/** Frequenza di default del backup: settimanale (D-14). */
export const DEFAULT_BACKUP_FREQUENCY_DAYS = 7;

const DAY_MS = 86_400_000;

/**
 * Stato dell'indicatore: verde finché il backup è nella frequenza, giallo fino al doppio,
 * rosso oltre (o se non è mai stato fatto un backup fuori dal dispositivo).
 */
export function backupHealth(
  lastSuccessAt: string | null | undefined,
  now: Date,
  frequencyDays = DEFAULT_BACKUP_FREQUENCY_DAYS,
): BackupHealth {
  if (!lastSuccessAt) return 'never';
  const age = now.getTime() - Date.parse(lastSuccessAt);
  if (age < frequencyDays * DAY_MS) return 'ok';
  if (age < 2 * frequencyDays * DAY_MS) return 'due';
  return 'overdue';
}

export function daysSince(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / DAY_MS));
}

/** Nome del file: `kinesis-backup-2026-12-11-1530.kbak` (ora locale del dispositivo). */
export function backupFileName(at: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `kinesis-backup-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(
    at.getHours(),
  )}${p(at.getMinutes())}.kbak`;
}

/** Backup conservati su Google Drive: dopo un salvataggio riuscito si eliminano i più vecchi. */
export const DRIVE_BACKUPS_KEPT = 10;

/** I backup da eliminare per tenerne solo `keep`, i più recenti per data di creazione. */
export function backupsToPrune<T extends { createdAt: string }>(
  files: readonly T[],
  keep = DRIVE_BACKUPS_KEPT,
): T[] {
  return [...files]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(Math.max(0, keep));
}
