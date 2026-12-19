/** Repository dei percorsi (piani di trattamento), righe e rate (RF-PIA). */
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import {
  appointment,
  appointmentItem,
  payment,
  paymentAllocation,
  planInstallment,
  planLine,
  treatmentPlan,
  treatmentType,
} from '../schema';
import type { DbOrTx } from '../types';

export type PlanRow = typeof treatmentPlan.$inferSelect;
export type NewPlanRow = typeof treatmentPlan.$inferInsert;
export type PlanLineRow = typeof planLine.$inferSelect;
export type NewPlanLineRow = typeof planLine.$inferInsert;
export type InstallmentRow = typeof planInstallment.$inferSelect;

export interface PlanLineView extends PlanLineRow {
  treatmentName: string;
  color: string;
}

export function insertPlan(db: DbOrTx, row: NewPlanRow): void {
  db.insert(treatmentPlan).values(row).run();
}

export function updatePlanRow(db: DbOrTx, id: string, values: Partial<NewPlanRow>): void {
  db.update(treatmentPlan).set(values).where(eq(treatmentPlan.id, id)).run();
}

export function getPlan(db: DbOrTx, id: string): PlanRow | undefined {
  return db.select().from(treatmentPlan).where(eq(treatmentPlan.id, id)).get();
}

export function listPatientPlans(db: DbOrTx, patientId: string): PlanRow[] {
  return db
    .select()
    .from(treatmentPlan)
    .where(eq(treatmentPlan.patientId, patientId))
    .orderBy(desc(treatmentPlan.startOn), desc(treatmentPlan.createdAt))
    .all();
}

export function insertPlanLines(db: DbOrTx, rows: NewPlanLineRow[]): void {
  if (rows.length) db.insert(planLine).values(rows).run();
}

export function planLines(db: DbOrTx, planId: string): PlanLineView[] {
  return db
    .select({
      id: planLine.id,
      planId: planLine.planId,
      treatmentTypeId: planLine.treatmentTypeId,
      sessionsCount: planLine.sessionsCount,
      agreedPriceCents: planLine.agreedPriceCents,
      durationMin: planLine.durationMin,
      position: planLine.position,
      createdAt: planLine.createdAt,
      updatedAt: planLine.updatedAt,
      treatmentName: treatmentType.name,
      color: treatmentType.color,
    })
    .from(planLine)
    .innerJoin(treatmentType, eq(treatmentType.id, planLine.treatmentTypeId))
    .where(eq(planLine.planId, planId))
    .orderBy(asc(planLine.position))
    .all();
}

export function insertInstallments(
  db: DbOrTx,
  rows: (typeof planInstallment.$inferInsert)[],
): void {
  if (rows.length) db.insert(planInstallment).values(rows).run();
}

export function planInstallments(db: DbOrTx, planId: string): InstallmentRow[] {
  return db
    .select()
    .from(planInstallment)
    .where(and(eq(planInstallment.planId, planId), isNull(planInstallment.cancelledAt)))
    .orderBy(asc(planInstallment.dueOn), asc(planInstallment.number))
    .all();
}

/** Voci in calendario associate alle righe del percorso, con stato e quanto è già coperto. */
export function planItems(db: DbOrTx, planId: string) {
  return db
    .select({
      itemId: appointmentItem.id,
      lineId: appointmentItem.planLineId,
      appointmentId: appointment.id,
      startAt: appointment.startAt,
      status: appointment.status,
      dueCents: appointmentItem.dueCents,
    })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .innerJoin(planLine, eq(planLine.id, appointmentItem.planLineId))
    .where(eq(planLine.planId, planId))
    .orderBy(asc(appointment.startAt), asc(appointmentItem.id))
    .all()
    .map((r) => ({ ...r, lineId: r.lineId! }));
}

/** Pagamenti registrati sul percorso (anticipi e rate). */
export function planPayments(db: DbOrTx, planId: string) {
  return db
    .select()
    .from(payment)
    .where(and(eq(payment.planId, planId), eq(payment.kind, 'payment')))
    .orderBy(asc(payment.paidOn), asc(payment.createdAt))
    .all();
}

/** Ripartizioni dei pagamenti del percorso sulle sue voci. */
export function planPaymentAllocations(db: DbOrTx, planId: string) {
  return db
    .select({
      id: paymentAllocation.id,
      paymentId: paymentAllocation.paymentId,
      itemId: paymentAllocation.appointmentItemId,
      amountCents: paymentAllocation.amountCents,
    })
    .from(paymentAllocation)
    .innerJoin(payment, eq(payment.id, paymentAllocation.paymentId))
    .where(eq(payment.planId, planId))
    .all();
}

/** Quanto è coperto su ogni voce da pagamenti **non** del percorso (es. "Segna pagato"). */
export function coveredByOthers(
  db: DbOrTx,
  planId: string,
  itemIds: string[],
): Map<string, number> {
  if (itemIds.length === 0) return new Map();
  const rows = db
    .select({
      itemId: paymentAllocation.appointmentItemId,
      total: sql<number>`sum(${paymentAllocation.amountCents})`,
    })
    .from(paymentAllocation)
    .innerJoin(payment, eq(payment.id, paymentAllocation.paymentId))
    .where(
      and(
        inArray(paymentAllocation.appointmentItemId, itemIds),
        sql`(${payment.planId} is null or ${payment.planId} <> ${planId})`,
      ),
    )
    .groupBy(paymentAllocation.appointmentItemId)
    .all();
  return new Map(rows.map((r) => [r.itemId, Number(r.total)]));
}

export function planIdsOfItems(db: DbOrTx, appointmentId: string): string[] {
  return db
    .selectDistinct({ planId: planLine.planId })
    .from(appointmentItem)
    .innerJoin(planLine, eq(planLine.id, appointmentItem.planLineId))
    .where(eq(appointmentItem.appointmentId, appointmentId))
    .all()
    .map((r) => r.planId);
}

export function planIdOfLine(db: DbOrTx, lineId: string): string | undefined {
  return db.select({ planId: planLine.planId }).from(planLine).where(eq(planLine.id, lineId)).get()
    ?.planId;
}
