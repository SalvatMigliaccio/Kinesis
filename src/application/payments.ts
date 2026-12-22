/**
 * Casi d'uso dei pagamenti: solo **registro degli incassi** (RF-PAG-01…04, 06, 08; C-11).
 * Nessuna elaborazione di pagamenti, nessuna rete: si annotano incassi già avvenuti.
 */
import { getAppointment } from '../data/repositories/appointments';
import { getPatient } from '../data/repositories/patients';
import {
  addToAllocation,
  appointmentItemBalances,
  creditSources,
  deleteAllocationsOfPayment,
  deletePaymentRow,
  getPayment,
  insertAllocations,
  insertPayment,
  lastPaymentMethod,
  listPatientPayments,
  openSessionRows,
  patientItemBalances,
  updatePaymentRow,
  type ItemBalanceRow,
  type PaymentRow,
} from '../data/repositories/payments';
import { sum } from '../domain/money';
import {
  allocateCredit,
  patientBalance,
  residual,
  validatePayment,
  type OpenItem,
  type PatientBalance,
  type PaymentError,
  type PaymentInput,
  type PaymentMethod,
} from '../domain/payments';
import { instantToLocalDate } from '../domain/time';
import { groupToCollect, type ToCollectSummary } from '../domain/toCollect';
import { activePrepaidPlans } from '../data/repositories/plans';
import type { AppContext } from './context';
import { deletePlanPayment, patientPlans, planDetails, type PlanDetail } from './plans';

const toOpen = (r: ItemBalanceRow): OpenItem => ({
  itemId: r.itemId,
  startAt: r.startAt,
  dueCents: r.dueCents,
  allocatedCents: r.allocatedCents,
});

export type PaymentSaveResult =
  | { ok: true; id: string }
  | { ok: false; errors: (PaymentError | 'patient_not_found' | 'not_found')[] };

function writeAllocations(ctx: AppContext, paymentId: string, input: PaymentInput, now: string) {
  insertAllocations(
    ctx.db,
    input.allocations.map((a) => ({
      id: ctx.newId(),
      paymentId,
      appointmentItemId: a.itemId,
      amountCents: a.amountCents,
      createdAt: now,
      updatedAt: now,
    })),
  );
}

/** Registrazione completa (RF-PAG-02/03/04): la parte non ripartita resta come credito. */
export function recordPayment(
  ctx: AppContext,
  patientId: string,
  input: PaymentInput,
): PaymentSaveResult {
  if (!getPatient(ctx.db, patientId)) return { ok: false, errors: ['patient_not_found'] };
  const items = patientItemBalances(ctx.db, patientId).map(toOpen);
  const errors = validatePayment(input, items);
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    insertPayment(tx, {
      id,
      patientId,
      amountCents: input.amountCents,
      paidOn: input.paidOn,
      method: input.method,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    });
    writeAllocations(c, id, input, now);
  });
  return { ok: true, id };
}

/** Modifica (RF-PAG-06 CA1): i residui si calcolano escludendo le quote di questo pagamento. */
export function updatePayment(ctx: AppContext, id: string, input: PaymentInput): PaymentSaveResult {
  const row = getPayment(ctx.db, id);
  // Gli incassi di un percorso si correggono con `updatePlanPayment`, che ricalcola le coperture.
  if (!row || row.planId) return { ok: false, errors: ['not_found'] };
  const items = patientItemBalances(ctx.db, row.patientId, id).map(toOpen);
  const errors = validatePayment(input, items);
  if (errors.length) return { ok: false, errors };
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    updatePaymentRow(tx, id, {
      amountCents: input.amountCents,
      paidOn: input.paidOn,
      method: input.method,
      notes: input.notes?.trim() || null,
      updatedAt: now,
    });
    deleteAllocationsOfPayment(tx, id);
    writeAllocations(c, id, input, now);
  });
  return { ok: true, id };
}

/** Eliminazione (RF-PAG-06 CA2): le sedute coperte tornano da incassare per la loro parte. */
export function deletePayment(ctx: AppContext, id: string): boolean {
  const row = getPayment(ctx.db, id);
  if (!row) return false;
  if (row.planId) return deletePlanPayment(ctx, id);
  deletePaymentRow(ctx.db, id);
  return true;
}

/** Quanto resta da incassare su una seduta, con le voci aperte. */
export function appointmentBalance(ctx: AppContext, appointmentId: string) {
  const items = appointmentItemBalances(ctx.db, appointmentId, false);
  const due = sum(items.map((i) => i.dueCents));
  const paid = sum(items.map((i) => Math.min(i.dueCents, i.allocatedCents)));
  return { items, dueCents: due, paidCents: paid, residualCents: Math.max(0, due - paid) };
}

export type MarkPaidResult =
  | { ok: true; paymentId: string; amountCents: number; method: PaymentMethod }
  | { ok: false; reason: 'not_found' | 'nothing_to_pay' };

/**
 * "Segna pagato" (RF-PAG-01): un incasso pari al residuo di tutta la seduta, data di oggi e metodo
 * dell'ultimo pagamento (o contanti la prima volta). Restituisce l'id per l'"Annulla".
 */
export function markAppointmentPaid(
  ctx: AppContext,
  appointmentId: string,
  method?: PaymentMethod,
): MarkPaidResult {
  const appointment = getAppointment(ctx.db, appointmentId);
  if (!appointment) return { ok: false, reason: 'not_found' };
  const open = appointmentItemBalances(ctx.db, appointmentId)
    .map((i) => ({ itemId: i.itemId, amountCents: residual(i) }))
    .filter((a) => a.amountCents > 0);
  const amount = sum(open.map((a) => a.amountCents));
  if (amount <= 0) return { ok: false, reason: 'nothing_to_pay' };
  const chosen = method ?? lastPaymentMethod(ctx.db) ?? 'cash';
  const r = recordPayment(ctx, appointment.patientId, {
    amountCents: amount,
    paidOn: instantToLocalDate(ctx.now()),
    method: chosen,
    allocations: open,
  });
  if (!r.ok) return { ok: false, reason: 'nothing_to_pay' };
  return { ok: true, paymentId: r.id, amountCents: amount, method: chosen };
}

/** Credito disponibile del paziente: parti non ripartite dei suoi pagamenti (RF-PAG-08 CA1). */
export function patientCredit(ctx: AppContext, patientId: string): number {
  return sum(creditSources(ctx.db, patientId).map((s) => s.freeCents));
}

/**
 * "Usa credito" su una seduta (RF-PAG-08 CA2): non è un nuovo incasso, si ripartiscono le parti
 * libere dei pagamenti già registrati. Restituisce quanto è stato coperto.
 */
export function applyCreditToAppointment(ctx: AppContext, appointmentId: string): number {
  const appointment = getAppointment(ctx.db, appointmentId);
  if (!appointment) return 0;
  const allocations = allocateCredit(
    creditSources(ctx.db, appointment.patientId),
    appointmentItemBalances(ctx.db, appointmentId).map(toOpen),
  );
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    for (const a of allocations)
      addToAllocation(tx, {
        id: ctx.newId(),
        paymentId: a.paymentId,
        appointmentItemId: a.itemId,
        amountCents: a.amountCents,
        createdAt: now,
        updatedAt: now,
      });
  });
  return sum(allocations.map((a) => a.amountCents));
}

/** Riepilogo della scheda paziente (RF-SCH-01 CA2) e voci aperte per il modulo. */
export function patientAccount(
  ctx: AppContext,
  patientId: string,
): {
  balance: PatientBalance;
  openItems: ItemBalanceRow[];
  payments: ReturnType<typeof listPatientPayments>;
  plans: PlanDetail[];
} {
  const now = ctx.now().toISOString();
  const items = patientItemBalances(ctx.db, patientId);
  const payments = listPatientPayments(ctx.db, patientId).filter((p) => p.kind === 'payment');
  const plans = patientPlans(ctx, patientId);
  const active = plans.filter((d) => d.plan.status === 'active');
  const activeIds = new Set(active.map((d) => d.plan.id));
  const balance = patientBalance(
    items.map((i) => ({ ...toOpen(i), future: i.startAt > now })),
    // Il non usato di un percorso in corso è disponibile sul percorso, non credito (RF-PAG-05).
    payments.map((p) => ({
      amountCents: p.amountCents,
      allocatedCents: p.planId && activeIds.has(p.planId) ? p.amountCents : p.allocatedCents,
    })),
    active
      .filter((d) => d.plan.paymentMode !== 'per_session')
      .map((d) => ({
        openCents: Math.max(0, d.totalCents - d.paidCents),
        overdueCents: sum(d.dues.filter((x) => x.overdue).map((x) => x.openCents)),
      })),
  );
  return { balance, openItems: items.filter((i) => residual(i) > 0), payments, plans };
}

/** Voci aperte del paziente per il modulo di un pagamento (escludendo, in modifica, quello stesso). */
export function openItemsForPayment(
  ctx: AppContext,
  patientId: string,
  editingPaymentId?: string,
): ItemBalanceRow[] {
  return patientItemBalances(ctx.db, patientId, editingPaymentId).filter((i) => residual(i) > 0);
}

export function getPaymentWithAllocations(
  ctx: AppContext,
  id: string,
): (PaymentRow & { allocations: { itemId: string; amountCents: number }[] }) | undefined {
  const row = getPayment(ctx.db, id);
  if (!row) return undefined;
  const view = listPatientPayments(ctx.db, row.patientId).find((p) => p.id === id);
  return {
    ...row,
    allocations: (view?.allocations ?? []).map((a) => ({
      itemId: a.itemId,
      amountCents: a.amountCents,
    })),
  };
}

/**
 * Elenco "da incassare" (RF-REP-04 base). Con un periodo si considerano solo le sedute che
 * iniziano nel periodo (CA1b).
 */
export function toCollectList(
  ctx: AppContext,
  period?: { startAt: string; endAt: string },
): ToCollectSummary {
  // Percorsi anticipati e a rate: quanto manca al totale, con lo scaduto in evidenza. Con un
  // periodo contano solo le scadenze nel periodo (CA1b).
  const prepaid = activePrepaidPlans(ctx.db);
  const details = planDetails(
    ctx,
    prepaid.map((pl) => pl.planId),
  );
  const planRows = prepaid.flatMap((pl) => {
    const d = details.get(pl.planId);
    if (!d) return [];
    const from = period ? instantToLocalDate(period.startAt) : null;
    const to = period ? instantToLocalDate(period.endAt) : null;
    const dues = d.dues.filter((x) => !period || (x.dueOn >= from! && x.dueOn < to!));
    const openCents = period
      ? sum(dues.map((x) => x.openCents))
      : Math.max(0, d.totalCents - d.paidCents);
    const overdueCents = sum(dues.filter((x) => x.overdue).map((x) => x.openCents));
    return [{ ...pl, openCents, overdueCents }];
  });
  return groupToCollect(
    openSessionRows(ctx.db, period?.startAt, period?.endAt),
    ctx.now(),
    planRows,
  );
}

/** Da incassare per paziente (sedute e percorsi), per il filtro "Saldo aperto" (RF-PAZ-08 CA2). */
export function openBalances(ctx: AppContext): Map<string, number> {
  return new Map(toCollectList(ctx).patients.map((p) => [p.patientId, p.totalCents]));
}
