/**
 * Istantanea logica del database per il backup (ADR-06, docs/09-architettura.md §9.2 e §9.4).
 * Lettura di tutte le tabelle in un'unica transazione; ripristino atomico in una transazione:
 * se un controllo fallisce, i dati attuali restano intatti.
 */
import { sql } from 'drizzle-orm';

import { schema } from '../schema';
import type { Db } from '../types';

/** Tabelle che vanno nel backup, in ordine di dipendenza (prima chi è riferito). */
export const BACKUP_TABLES = [
  'patient',
  'treatmentType',
  'treatmentPlan',
  'planLine',
  'planInstallment',
  'planChange',
  'appointment',
  'appointmentItem',
  'payment',
  'paymentAllocation',
  'document',
  'documentFile',
  'documentEvent',
  'calendarClosure',
  'setting',
] as const satisfies readonly (keyof typeof schema)[];
// backupBlob e backupLog sono locali al dispositivo e non viaggiano nel backup.
// I convenzionati non stanno nel database (archivio cifrato a parte): non vanno nel backup e il
// ripristino non li tocca.

export type BackupTableName = (typeof BACKUP_TABLES)[number];
export type SnapshotTables = Record<BackupTableName, Record<string, unknown>[]>;

export function readSnapshot(db: Db): SnapshotTables {
  return db.transaction((tx) => {
    const out = {} as SnapshotTables;
    for (const name of BACKUP_TABLES) out[name] = tx.select().from(schema[name]).all();
    return out;
  });
}

export function countRows(tables: SnapshotTables): Record<BackupTableName, number> {
  const counts = {} as Record<BackupTableName, number>;
  for (const name of BACKUP_TABLES) counts[name] = tables[name]?.length ?? 0;
  return counts;
}

export class SnapshotIntegrityError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Controlli di integrità falliti: ${problems.join('; ')}`);
  }
}

/** Righe per inserimento a blocchi: SQLite limita il numero di parametri per istruzione. */
const CHUNK = 50;

/**
 * Sostituisce tutti i dati con quelli dell'istantanea, in un'unica transazione. Prima di
 * confermare controlla chiavi esterne e conteggi; in caso di problemi annulla tutto.
 */
export function replaceWithSnapshot(db: Db, tables: SnapshotTables): void {
  db.transaction((tx) => {
    for (const name of [...BACKUP_TABLES].reverse()) tx.delete(schema[name]).run();
    for (const name of BACKUP_TABLES) {
      const rows = tables[name] ?? [];
      for (let i = 0; i < rows.length; i += CHUNK)
        tx.insert(schema[name])
          .values(rows.slice(i, i + CHUNK) as never)
          .run();
    }
    const problems: string[] = [];
    const fk = tx.all<{ table: string }>(sql`PRAGMA foreign_key_check`);
    if (fk.length)
      problems.push(
        `chiavi esterne non valide in ${[...new Set(fk.map((r) => r.table))].join(', ')}`,
      );
    for (const name of BACKUP_TABLES) {
      const n =
        tx
          .select({ n: sql<number>`count(*)` })
          .from(schema[name])
          .get()?.n ?? 0;
      if (Number(n) !== (tables[name]?.length ?? 0)) problems.push(`conteggio diverso in ${name}`);
    }
    if (problems.length) throw new SnapshotIntegrityError(problems);
  });
}
