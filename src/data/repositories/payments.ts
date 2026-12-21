/** Repository dei pagamenti e delle ripartizioni (RF-PAG, RF-SCH-01, RF-REP-04 base). */
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';

import type { PaymentMethod } from '../../domain/payments';
import {
  appointment,
  appointmentItem,
  patient,
  payment,
  paymentAllocation,
  treatmentType,
} from '../schema';
import type { DbOrTx } from '../types';

export type PaymentRow = typeof payment.$inferSelect;
export type NewPaymentRow = typeof payment.$inferInsert;
export type NewAllocationRow = typeof paymentAllocation.$inferInsert;

/**
 * Voci che si pagano seduta per seduta: senza percorso, o di un percorso "a seduta". Quelle dei
 * percorsi anticipati o a rate sono coperte dai pagamenti del percorso (RF-PIA-06 CA1).
 */
function payableBySession() {
  return sql`(${appointmentItem.planLineId} is null or exists (select 1 from plan_line pl join treatment_plan tp on tp.id = pl.plan_id where pl.id = ${appointmentItem.planLineId} and tp.payment_mode = 'per_session'))`;
}

/** Voce di seduta con dovuto e quanto già ripartito (escluso, se indicato, un pagamento). */
export interface ItemBalanceRow {
  itemId: string;
  appointmentId: string;
  startAt: string;
  status: 'scheduled' | 'done';
  treatmentName: string;
  dueCents: number;
  allocatedCents: number;
}

function allocatedExpr(excludePaymentId?: string) {
  return excludePaymentId
    ? sql<number>`coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id} and pa.payment_id <> ${excludePaymentId}), 0)`
    : sql<number>`coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id}), 0)`;
}

function itemBalances(
  db: DbOrTx,
  where: ReturnType<typeof eq>,
  excludePaymentId?: string,
  payableOnly = true,
): ItemBalanceRow[] {
  return (
    db
      .select({
        itemId: appointmentItem.id,
        appointmentId: appointment.id,
        startAt: appointment.startAt,
        status: appointment.status,
        treatmentName: treatmentType.name,
        dueCents: appointmentItem.dueCents,
        allocatedCents: allocatedExpr(excludePaymentId),
      })
      .from(appointmentItem)
      .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
      .innerJoin(treatmentType, eq(treatmentType.id, appointmentItem.treatmentTypeId))
      // Le voci di un percorso anticipato o a rate saranno coperte dai pagamenti del percorso (M5).
      .where(payableOnly ? and(where, payableBySession()) : where)
      .orderBy(asc(appointment.startAt), asc(appointmentItem.position))
      .all()
      .map((r) => ({ ...r, allocatedCents: Number(r.allocatedCents) }))
  );
}

export function patientItemBalances(
  db: DbOrTx,
  patientId: string,
  excludePaymentId?: string,
): ItemBalanceRow[] {
  return itemBalances(db, eq(appointment.patientId, patientId), excludePaymentId);
}

/**
 * Voci di un appuntamento. Con `payableOnly` (default) solo quelle che si pagano seduta per seduta,
 * per "Segna pagato" e "Usa credito"; senza, tutte, per mostrare il residuo.
 */
export function appointmentItemBalances(
  db: DbOrTx,
  appointmentId: string,
  payableOnly = true,
): ItemBalanceRow[] {
  return itemBalances(db, eq(appointment.id, appointmentId), undefined, payableOnly);
}

export function getPayment(db: DbOrTx, id: string): PaymentRow | undefined {
  return db.select().from(payment).where(eq(payment.id, id)).get();
}

export function insertPayment(db: DbOrTx, row: NewPaymentRow): void {
  db.insert(payment).values(row).run();
}

export function updatePaymentRow(db: DbOrTx, id: string, values: Partial<NewPaymentRow>): void {
  db.update(payment).set(values).where(eq(payment.id, id)).run();
}

export function deletePaymentRow(db: DbOrTx, id: string): void {
  db.delete(payment).where(eq(payment.id, id)).run();
}

export function insertAllocations(db: DbOrTx, rows: NewAllocationRow[]): void {
  if (rows.length) db.insert(paymentAllocation).values(rows).run();
}

export function deleteAllocationsOfPayment(db: DbOrTx, paymentId: string): void {
  db.delete(paymentAllocation).where(eq(paymentAllocation.paymentId, paymentId)).run();
}

/** Somma per coppia pagamento–voce: con "Usa credito" una coppia esistente si aggiorna. */
export function addToAllocation(
  db: DbOrTx,
  row: Required<
    Pick<
      NewAllocationRow,
      'id' | 'paymentId' | 'appointmentItemId' | 'amountCents' | 'createdAt' | 'updatedAt'
    >
  >,
): void {
  db.insert(paymentAllocation)
    .values(row)
    .onConflictDoUpdate({
      target: [paymentAllocation.paymentId, paymentAllocation.appointmentItemId],
      set: {
        amountCents: sql`${paymentAllocation.amountCents} + ${row.amountCents}`,
        updatedAt: row.updatedAt,
      },
    })
    .run();
}

export interface PaymentView extends PaymentRow {
  allocatedCents: number;
  allocations: {
    itemId: string;
    appointmentId: string;
    startAt: string;
    treatmentName: string;
    amountCents: number;
  }[];
}

/** Pagamenti del paziente, dal più recente, con le sedute coperte (RF-SCH-01 CA4). */
export function listPatientPayments(db: DbOrTx, patientId: string): PaymentView[] {
  const rows = db
    .select()
    .from(payment)
    .where(eq(payment.patientId, patientId))
    .orderBy(desc(payment.paidOn), desc(payment.createdAt))
    .all();
  if (rows.length === 0) return [];
  const allocs = db
    .select({
      paymentId: paymentAllocation.paymentId,
      itemId: paymentAllocation.appointmentItemId,
      appointmentId: appointment.id,
      startAt: appointment.startAt,
      treatmentName: treatmentType.name,
      amountCents: paymentAllocation.amountCents,
    })
    .from(paymentAllocation)
    .innerJoin(appointmentItem, eq(appointmentItem.id, paymentAllocation.appointmentItemId))
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .innerJoin(treatmentType, eq(treatmentType.id, appointmentItem.treatmentTypeId))
    .where(
      inArray(
        paymentAllocation.paymentId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(appointment.startAt))
    .all();
  return rows.map((p) => {
    const mine = allocs.filter((a) => a.paymentId === p.id).map(({ paymentId: _, ...a }) => a);
    return { ...p, allocations: mine, allocatedCents: mine.reduce((s, a) => s + a.amountCents, 0) };
  });
}

/** Pagamenti del paziente con una parte non ripartita (credito), per "Usa credito". */
export function creditSources(db: DbOrTx, patientId: string) {
  return (
    db
      .select({
        paymentId: payment.id,
        paidOn: payment.paidOn,
        createdAt: payment.createdAt,
        freeCents: sql<number>`${payment.amountCents} - coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.payment_id = "payment"."id"), 0)`,
      })
      .from(payment)
      // Credito: pagamenti senza percorso, o di un percorso concluso o interrotto (RF-PIA-08 CA2).
      .where(
        and(
          eq(payment.patientId, patientId),
          eq(payment.kind, 'payment'),
          sql`(${payment.planId} is null or exists (select 1 from treatment_plan tp where tp.id = ${payment.planId} and tp.status <> 'active'))`,
        ),
      )
      .all()
      .map((r) => ({ ...r, freeCents: Number(r.freeCents) }))
      .filter((r) => r.freeCents > 0)
  );
}

/** Incassato nel periodo, per data di incasso (criterio di cassa, RF-HOM-01 CA4). */
export function incomeBetween(db: DbOrTx, fromDate: string, toDateInclusive: string): number {
  const row = db
    .select({ total: sql<number>`coalesce(sum(${payment.amountCents}), 0)` })
    .from(payment)
    .where(
      and(
        eq(payment.kind, 'payment'),
        gte(payment.paidOn, fromDate),
        lte(payment.paidOn, toDateInclusive),
      ),
    )
    .get();
  return Number(row?.total ?? 0);
}

/** Metodo dell'ultimo pagamento registrato: proposto dal "Segna pagato" (RF-PAG-01 CA1). */
export function lastPaymentMethod(db: DbOrTx): PaymentMethod | undefined {
  return db
    .select({ method: payment.method })
    .from(payment)
    .orderBy(desc(payment.createdAt))
    .limit(1)
    .get()?.method;
}

/** Da incassare per paziente (sedute svolte e prenotate), per il filtro "Saldo aperto". */
export function openBalanceByPatient(db: DbOrTx): Map<string, number> {
  const rows = db
    .select({
      patientId: appointment.patientId,
      open: sql<number>`sum(max(0, ${appointmentItem.dueCents} - coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id}), 0)))`,
    })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .where(payableBySession())
    .groupBy(appointment.patientId)
    .all();
  return new Map(
    rows.map((r) => [r.patientId, Number(r.open)]).filter(([, v]) => Number(v) > 0) as [
      string,
      number,
    ][],
  );
}

/** Da incassare per le sedute con inizio nel periodo (Home, RF-HOM-01 CA4). */
export function toCollectBetween(db: DbOrTx, fromIso: string, toIso: string): number {
  const row = db
    .select({
      open: sql<number>`coalesce(sum(max(0, ${appointmentItem.dueCents} - coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id}), 0))), 0)`,
    })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .where(
      and(
        payableBySession(),
        gte(appointment.startAt, fromIso),
        sql`${appointment.startAt} < ${toIso}`,
      ),
    )
    .get();
  return Number(row?.open ?? 0);
}

/** Ripartizioni di una voce, dalla più recente (per ridurle quando il prezzo scende). */
export function allocationsOfItem(db: DbOrTx, itemId: string) {
  return db
    .select({
      id: paymentAllocation.id,
      amountCents: paymentAllocation.amountCents,
    })
    .from(paymentAllocation)
    .innerJoin(payment, eq(payment.id, paymentAllocation.paymentId))
    .where(eq(paymentAllocation.appointmentItemId, itemId))
    .orderBy(desc(payment.paidOn), desc(payment.createdAt))
    .all();
}

export function setAllocationAmount(
  db: DbOrTx,
  id: string,
  amountCents: number,
  nowIso: string,
): void {
  if (amountCents <= 0) db.delete(paymentAllocation).where(eq(paymentAllocation.id, id)).run();
  else
    db.update(paymentAllocation)
      .set({ amountCents, updatedAt: nowIso })
      .where(eq(paymentAllocation.id, id))
      .run();
}

export function deleteAllocationsOfItems(db: DbOrTx, itemIds: string[]): void {
  if (itemIds.length)
    db.delete(paymentAllocation).where(inArray(paymentAllocation.appointmentItemId, itemIds)).run();
}

/**
 * Voci con un residuo di tutti i pazienti, per l'elenco "da incassare" (RF-REP-04).
 * Con `fromIso`/`toIso` si limita alle sedute con inizio nel periodo.
 */
export function openSessionRows(db: DbOrTx, fromIso?: string, toIso?: string) {
  const residualSql = sql<number>`${appointmentItem.dueCents} - coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id}), 0)`;
  return db
    .select({
      patientId: patient.id,
      firstName: patient.firstName,
      lastName: patient.lastName,
      phoneE164: patient.phoneE164,
      appointmentId: appointment.id,
      startAt: appointment.startAt,
      endAt: appointment.endAt,
      treatmentName: treatmentType.name,
      residualCents: residualSql,
    })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .innerJoin(treatmentType, eq(treatmentType.id, appointmentItem.treatmentTypeId))
    .where(
      and(
        payableBySession(),
        sql`${residualSql} > 0`,
        fromIso ? gte(appointment.startAt, fromIso) : undefined,
        toIso ? sql`${appointment.startAt} < ${toIso}` : undefined,
      ),
    )
    .orderBy(asc(appointment.startAt), asc(appointmentItem.position))
    .all()
    .map((r) => ({ ...r, residualCents: Number(r.residualCents) }));
}

export function deleteAllocationPair(db: DbOrTx, paymentId: string, itemId: string): void {
  db.delete(paymentAllocation)
    .where(
      and(
        eq(paymentAllocation.paymentId, paymentId),
        eq(paymentAllocation.appointmentItemId, itemId),
      ),
    )
    .run();
}
