/** Repository dei percorsi (piani di trattamento), righe e rate (RF-PIA). */
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import {
  appointment,
  appointmentItem,
  patient,
  payment,
  paymentAllocation,
  planChange,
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

/** Toglie tutte le rate, anche quelle annullate: i numeri sono unici per percorso. */
export function deleteInstallments(db: DbOrTx, planId: string): void {
  db.delete(planInstallment).where(eq(planInstallment.planId, planId)).run();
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

/** Paziente e stato del percorso a cui appartiene una riga (controllo dell'associazione). */
export function planLineOwner(db: DbOrTx, lineId: string) {
  return db
    .select({
      planId: treatmentPlan.id,
      patientId: treatmentPlan.patientId,
      status: treatmentPlan.status,
      treatmentTypeId: planLine.treatmentTypeId,
      sessionsCount: planLine.sessionsCount,
    })
    .from(planLine)
    .innerJoin(treatmentPlan, eq(treatmentPlan.id, planLine.planId))
    .where(eq(planLine.id, lineId))
    .get();
}

export function updatePlanLineRow(db: DbOrTx, id: string, values: Partial<NewPlanLineRow>): void {
  db.update(planLine).set(values).where(eq(planLine.id, id)).run();
}

export function deletePlanLineRow(db: DbOrTx, id: string): void {
  db.delete(planLine).where(eq(planLine.id, id)).run();
}

export function insertPlanChange(db: DbOrTx, row: typeof planChange.$inferInsert): void {
  db.insert(planChange).values(row).run();
}

/** Voci associate a ogni riga (svolte + prenotate). */
export function usedByLine(db: DbOrTx, lineIds: string[]): Map<string, number> {
  if (lineIds.length === 0) return new Map();
  const rows = db
    .select({ lineId: appointmentItem.planLineId, n: sql<number>`count(*)` })
    .from(appointmentItem)
    .where(inArray(appointmentItem.planLineId, lineIds))
    .groupBy(appointmentItem.planLineId)
    .all();
  return new Map(rows.map((r) => [r.lineId!, Number(r.n)]));
}

/** Righe dei percorsi in corso del paziente, per proporle nel nuovo appuntamento (RF-PIA-03). */
export function activePlanLinesOfPatient(db: DbOrTx, patientId: string) {
  return db
    .select({
      lineId: planLine.id,
      planId: treatmentPlan.id,
      planTitle: treatmentPlan.title,
      paymentMode: treatmentPlan.paymentMode,
      treatmentTypeId: planLine.treatmentTypeId,
      treatmentName: treatmentType.name,
      color: treatmentType.color,
      sessionsCount: planLine.sessionsCount,
      agreedPriceCents: planLine.agreedPriceCents,
      durationMin: planLine.durationMin,
      position: planLine.position,
    })
    .from(planLine)
    .innerJoin(treatmentPlan, eq(treatmentPlan.id, planLine.planId))
    .innerJoin(treatmentType, eq(treatmentType.id, planLine.treatmentTypeId))
    .where(and(eq(treatmentPlan.patientId, patientId), eq(treatmentPlan.status, 'active')))
    .orderBy(asc(treatmentPlan.startOn), asc(planLine.position))
    .all();
}

/** Annulla le rate con scadenza dopo `today` (chiusura o interruzione, RF-PIA-08 CA2). */
export function cancelInstallmentsAfter(
  db: DbOrTx,
  planId: string,
  today: string,
  nowIso: string,
): number {
  const rows = db
    .select({ id: planInstallment.id })
    .from(planInstallment)
    .where(
      and(
        eq(planInstallment.planId, planId),
        isNull(planInstallment.cancelledAt),
        sql`${planInstallment.dueOn} > ${today}`,
      ),
    )
    .all();
  for (const r of rows)
    db.update(planInstallment)
      .set({ cancelledAt: nowIso, updatedAt: nowIso })
      .where(eq(planInstallment.id, r.id))
      .run();
  return rows.length;
}

/** Voci programmate e future del percorso, con quante voci ha il loro appuntamento. */
export function futureScheduledPlanItems(db: DbOrTx, planId: string, nowIso: string) {
  return db
    .select({
      itemId: appointmentItem.id,
      appointmentId: appointment.id,
      itemsInAppointment: sql<number>`(select count(*) from appointment_item ai where ai.appointment_id = ${appointment.id})`,
    })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .innerJoin(planLine, eq(planLine.id, appointmentItem.planLineId))
    .where(
      and(
        eq(planLine.planId, planId),
        eq(appointment.status, 'scheduled'),
        sql`${appointment.startAt} > ${nowIso}`,
      ),
    )
    .all()
    .map((r) => ({ ...r, itemsInAppointment: Number(r.itemsInAppointment) }));
}

export function planHistory(db: DbOrTx, planId: string) {
  return db
    .select()
    .from(planChange)
    .where(eq(planChange.planId, planId))
    .orderBy(desc(planChange.changedAt))
    .all();
}

/** Percorsi in corso anticipati o a rate di tutti i pazienti, per l'elenco "da incassare". */
export function activePrepaidPlans(db: DbOrTx) {
  return db
    .select({
      planId: treatmentPlan.id,
      title: treatmentPlan.title,
      paymentMode: treatmentPlan.paymentMode,
      patientId: patient.id,
      firstName: patient.firstName,
      lastName: patient.lastName,
      phoneE164: patient.phoneE164,
    })
    .from(treatmentPlan)
    .innerJoin(patient, eq(patient.id, treatmentPlan.patientId))
    .where(
      and(eq(treatmentPlan.status, 'active'), sql`${treatmentPlan.paymentMode} <> 'per_session'`),
    )
    .all();
}

/** Voci future e programmate della riga senza alcun pagamento ripartito (RF-PIA-05 CA3). */
export function futureUnpaidItemsOfLine(db: DbOrTx, lineId: string, nowIso: string) {
  return db
    .select({ itemId: appointmentItem.id })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .where(
      and(
        eq(appointmentItem.planLineId, lineId),
        eq(appointment.status, 'scheduled'),
        sql`${appointment.startAt} > ${nowIso}`,
        sql`not exists (select 1 from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id})`,
      ),
    )
    .all();
}

/** Divide gli id in blocchi: il numero di parametri di una query SQLite è limitato. */
function chunks(ids: readonly string[], size = 500): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = out.get(k);
    if (list) list.push(row);
    else out.set(k, [row]);
  }
  return out;
}

export interface PlanData {
  plan: PlanRow;
  lines: PlanLineView[];
  items: ReturnType<typeof planItems>;
  payments: ReturnType<typeof planPayments>;
  allocations: ReturnType<typeof planPaymentAllocations>;
  installments: InstallmentRow[];
  coveredByOthers: Map<string, number>;
}

/**
 * Tutti i dati di più percorsi con una query per tabella (RNF-PERF-04): stessi risultati di
 * `planLines`, `planItems`, `planPayments`, `planPaymentAllocations`, `planInstallments` e
 * `coveredByOthers` chiamate percorso per percorso, ma senza centinaia di query per l'elenco
 * "da incassare" e i resoconti.
 */
export function planDataFor(db: DbOrTx, planIds: readonly string[]): Map<string, PlanData> {
  const ids = [...new Set(planIds)];
  const plans: PlanRow[] = [];
  const lines: PlanLineView[] = [];
  const items: (ReturnType<typeof planItems>[number] & { planId: string })[] = [];
  const payments: ReturnType<typeof planPayments> = [];
  const allocations: (ReturnType<typeof planPaymentAllocations>[number] & { planId: string })[] =
    [];
  const installments: InstallmentRow[] = [];
  const covered: { planId: string; itemId: string; total: number }[] = [];
  for (const part of chunks(ids)) {
    plans.push(...db.select().from(treatmentPlan).where(inArray(treatmentPlan.id, part)).all());
    lines.push(
      ...db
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
        .where(inArray(planLine.planId, part))
        .orderBy(asc(planLine.position))
        .all(),
    );
    items.push(
      ...db
        .select({
          planId: planLine.planId,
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
        .where(inArray(planLine.planId, part))
        .orderBy(asc(appointment.startAt), asc(appointmentItem.id))
        .all()
        .map((r) => ({ ...r, lineId: r.lineId! })),
    );
    payments.push(
      ...db
        .select()
        .from(payment)
        .where(and(inArray(payment.planId, part), eq(payment.kind, 'payment')))
        .orderBy(asc(payment.paidOn), asc(payment.createdAt))
        .all(),
    );
    allocations.push(
      ...db
        .select({
          planId: sql<string>`${payment.planId}`,
          id: paymentAllocation.id,
          paymentId: paymentAllocation.paymentId,
          itemId: paymentAllocation.appointmentItemId,
          amountCents: paymentAllocation.amountCents,
        })
        .from(paymentAllocation)
        .innerJoin(payment, eq(payment.id, paymentAllocation.paymentId))
        .where(inArray(payment.planId, part))
        .all(),
    );
    installments.push(
      ...db
        .select()
        .from(planInstallment)
        .where(and(inArray(planInstallment.planId, part), isNull(planInstallment.cancelledAt)))
        .orderBy(asc(planInstallment.dueOn), asc(planInstallment.number))
        .all(),
    );
    covered.push(
      ...db
        .select({
          planId: planLine.planId,
          itemId: paymentAllocation.appointmentItemId,
          total: sql<number>`sum(${paymentAllocation.amountCents})`,
        })
        .from(paymentAllocation)
        .innerJoin(payment, eq(payment.id, paymentAllocation.paymentId))
        .innerJoin(appointmentItem, eq(appointmentItem.id, paymentAllocation.appointmentItemId))
        .innerJoin(planLine, eq(planLine.id, appointmentItem.planLineId))
        .where(
          and(
            inArray(planLine.planId, part),
            sql`(${payment.planId} is null or ${payment.planId} <> ${planLine.planId})`,
          ),
        )
        .groupBy(planLine.planId, paymentAllocation.appointmentItemId)
        .all(),
    );
  }
  const linesBy = groupBy(lines, (r) => r.planId);
  const itemsBy = groupBy(items, (r) => r.planId);
  const paymentsBy = groupBy(payments, (r) => r.planId!);
  const allocationsBy = groupBy(allocations, (r) => r.planId);
  const installmentsBy = groupBy(installments, (r) => r.planId);
  const coveredBy = groupBy(covered, (r) => r.planId);
  return new Map(
    plans.map((plan) => [
      plan.id,
      {
        plan,
        lines: linesBy.get(plan.id) ?? [],
        items: (itemsBy.get(plan.id) ?? []).map(({ planId: _, ...r }) => r),
        payments: paymentsBy.get(plan.id) ?? [],
        allocations: (allocationsBy.get(plan.id) ?? []).map(({ planId: _, ...r }) => r),
        installments: installmentsBy.get(plan.id) ?? [],
        coveredByOthers: new Map(
          (coveredBy.get(plan.id) ?? []).map((r) => [r.itemId, Number(r.total)]),
        ),
      },
    ]),
  );
}
