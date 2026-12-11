/** Registro dei backup eseguiti (RNF-BAK, RF-IMP-08). */
import { and, desc, eq } from 'drizzle-orm';

import { backupLog } from '../schema';
import type { DbOrTx } from '../types';

export type BackupLogRow = typeof backupLog.$inferSelect;
export type NewBackupLogRow = typeof backupLog.$inferInsert;

export function insertBackupLog(db: DbOrTx, row: NewBackupLogRow): void {
  db.insert(backupLog).values(row).run();
}

/** Ultimo backup riuscito che lascia una copia fuori dal dispositivo (file o Drive). */
export function lastOffDeviceBackup(db: DbOrTx): BackupLogRow | undefined {
  return db
    .select()
    .from(backupLog)
    .where(and(eq(backupLog.status, 'ok')))
    .orderBy(desc(backupLog.createdAt))
    .all()
    .find((r) => r.destination !== 'local');
}

export function listBackupLog(db: DbOrTx, limit = 10): BackupLogRow[] {
  return db.select().from(backupLog).orderBy(desc(backupLog.createdAt)).limit(limit).all();
}
