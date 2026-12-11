/** Repository delle prestazioni (RF-IMP-04). */
import { and, asc, count, eq, gte, isNull, lt, max } from 'drizzle-orm';

import { appointment, appointmentItem, planLine, treatmentType } from '../schema';
import type { DbOrTx } from '../types';

export type TreatmentRow = typeof treatmentType.$inferSelect;
export type NewTreatmentRow = typeof treatmentType.$inferInsert;

export function listTreatments(
  db: DbOrTx,
  opts: { includeArchived?: boolean } = {},
): TreatmentRow[] {
  return db
    .select()
    .from(treatmentType)
    .where(opts.includeArchived ? undefined : isNull(treatmentType.archivedAt))
    .orderBy(asc(treatmentType.sortOrder), asc(treatmentType.name))
    .all();
}

export function getTreatment(db: DbOrTx, id: string): TreatmentRow | undefined {
  return db.select().from(treatmentType).where(eq(treatmentType.id, id)).get();
}

export function nextSortOrder(db: DbOrTx): number {
  return (
    (db
      .select({ m: max(treatmentType.sortOrder) })
      .from(treatmentType)
      .get()?.m ?? -1) + 1
  );
}

export function insertTreatment(db: DbOrTx, row: NewTreatmentRow): void {
  db.insert(treatmentType).values(row).run();
}

export function updateTreatmentRow(db: DbOrTx, id: string, values: Partial<NewTreatmentRow>): void {
  db.update(treatmentType).set(values).where(eq(treatmentType.id, id)).run();
}

export function deleteTreatmentRow(db: DbOrTx, id: string): void {
  db.delete(treatmentType).where(eq(treatmentType.id, id)).run();
}

/** Usata in appuntamenti o percorsi: allora si archivia, non si cancella (RF-IMP-04 CA3). */
export function isTreatmentUsed(db: DbOrTx, id: string): boolean {
  const items =
    db
      .select({ n: count() })
      .from(appointmentItem)
      .where(eq(appointmentItem.treatmentTypeId, id))
      .get()?.n ?? 0;
  const lines =
    db.select({ n: count() }).from(planLine).where(eq(planLine.treatmentTypeId, id)).get()?.n ?? 0;
  return items + lines > 0;
}

/** Quante volte è stata erogata in un intervallo (colonna "Questo mese" del mockup). */
export function treatmentUsageBetween(
  db: DbOrTx,
  fromIso: string,
  toIso: string,
): Map<string, number> {
  const rows = db
    .select({ id: appointmentItem.treatmentTypeId, n: count() })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .where(and(gte(appointment.startAt, fromIso), lt(appointment.startAt, toIso)))
    .groupBy(appointmentItem.treatmentTypeId)
    .all();
  return new Map(rows.map((r) => [r.id, r.n]));
}
