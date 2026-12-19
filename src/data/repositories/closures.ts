/** Periodi di chiusura dello studio (RF-IMP-03): ferie, santo patrono e simili. */
import { and, asc, eq, gte, lte } from 'drizzle-orm';

import { calendarClosure } from '../schema';
import type { DbOrTx } from '../types';

export type ClosureRow = typeof calendarClosure.$inferSelect;

export function listClosurePeriods(db: DbOrTx): ClosureRow[] {
  return db.select().from(calendarClosure).orderBy(asc(calendarClosure.startOn)).all();
}

/** Periodi che toccano l'intervallo di date locali [fromDate, toDate]. */
export function closurePeriodsBetween(db: DbOrTx, fromDate: string, toDate: string): ClosureRow[] {
  return db
    .select()
    .from(calendarClosure)
    .where(and(lte(calendarClosure.startOn, toDate), gte(calendarClosure.endOn, fromDate)))
    .orderBy(asc(calendarClosure.startOn))
    .all();
}

export function insertClosurePeriod(db: DbOrTx, row: typeof calendarClosure.$inferInsert): void {
  db.insert(calendarClosure).values(row).run();
}

export function deleteClosurePeriod(db: DbOrTx, id: string): void {
  db.delete(calendarClosure).where(eq(calendarClosure.id, id)).run();
}
