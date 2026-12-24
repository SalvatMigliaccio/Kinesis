/**
 * Casi d'uso dei percorsi (RF-PIA-01, 02, 04, 06, 07; RF-PAG-05).
 * I pagamenti restano un registro degli incassi (C-11): anticipi e rate si annotano sul percorso
 * e coprono da soli le sedute in ordine di data (`reconcilePlan`, ADR-14, idempotente).
 */
import {
  deleteAppointmentItemRow,
  deleteAppointmentRow,
  insertAppointment,
  insertAppointmentItems,
  listAppointmentsBetween,
  updateAppointmentItemRow,
} from '../data/repositories/appointments';
import { getPatient, updatePatientRow } from '../data/repositories/patients';
import {
  deleteAllocationPair,
  deletePaymentRow,
  getPayment,
  insertAllocations,
  insertPayment,
  lastPaymentMethod,
  setAllocationAmount,
  updatePaymentRow,
} from '../data/repositories/payments';
import {
  activePlanLinesOfPatient,
  coveredByOthers,
  getPlan,
  insertInstallments,
  cancelInstallmentsAfter,
  deleteInstallments,
  deletePlanLineRow,
  futureScheduledPlanItems,
  futureUnpaidItemsOfLine,
  insertPlanChange,
  insertPlan,
  insertPlanLines,
  listPatientPlans,
  planIdOfLine,
  planHistory,
  planItems,
  planLineOwner,
  planLines,
  planPaymentAllocations,
  planPayments,
  updatePlanLineRow,
  updatePlanRow,
  usedByLine,
  type PlanLineView,
  type PlanRow,
  planDataFor,
  type PlanData,
} from '../data/repositories/plans';
import { availableOnPlan, diffAllocations, planCoverage } from '../domain/allocation';
import {
  installmentBalance,
  installmentStatuses,
  nextInstallmentToPay,
  parseCadence,
  proposeInstallments,
  validateInstallments,
  type InstallmentsError,
  type InstallmentStatus,
} from '../domain/installments';
import { sum } from '../domain/money';
import type { PaymentMethod } from '../domain/payments';
import {
  generatePlanSessions,
  planProgress,
  planTotal,
  sessionNumbers,
  validatePlan,
  type GeneratedSession,
  type PlanError,
  type PlanInput,
  type PlanLineInput,
  type PlanPaymentMode,
  type PlanProgress,
  type WeeklySlot,
} from '../domain/plans';
import { instantToLocalDate, type LocalDate } from '../domain/time';
import type { AppContext } from './context';

export type PlanSaveResult =
  { ok: true; id: string } | { ok: false; errors: (PlanError | 'patient_not_found')[] };

/** Riscrive le rate del percorso, numerate in ordine di scadenza. */
function writeInstallments(
  ctx: AppContext,
  planId: string,
  list: readonly { dueOn: LocalDate; amountCents: number }[],
): void {
  const now = ctx.now().toISOString();
  deleteInstallments(ctx.db, planId);
  insertInstallments(
    ctx.db,
    [...list]
      .sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0))
      .map((i, k) => ({
        id: ctx.newId(),
        planId,
        number: k + 1,
        dueOn: i.dueOn,
        amountCents: i.amountCents,
        createdAt: now,
        updatedAt: now,
      })),
  );
}

/** Nuovo percorso con righe e, per la modalità a rate, le scadenze (RF-PIA-01, RF-PIA-07). */
export function createPlan(ctx: AppContext, patientId: string, input: PlanInput): PlanSaveResult {
  if (!getPatient(ctx.db, patientId)) return { ok: false, errors: ['patient_not_found'] };
  const errors = validatePlan(input);
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    insertPlan(tx, {
      id,
      patientId,
      title: input.title.trim(),
      startOn: input.startOn,
      weeklyFrequency: input.weeklyFrequency,
      paymentMode: input.paymentMode,
      installmentCount: input.paymentMode === 'installments' ? input.installments!.length : null,
      installmentCadence:
        input.paymentMode === 'installments' ? (input.installmentCadence ?? 'monthly') : null,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    });
    insertPlanLines(
      tx,
      input.lines.map((l, position) => ({
        id: ctx.newId(),
        planId: id,
        treatmentTypeId: l.treatmentTypeId,
        sessionsCount: l.sessionsCount,
        agreedPriceCents: l.agreedPriceCents,
        durationMin: l.durationMin,
        position,
        createdAt: now,
        updatedAt: now,
      })),
    );
    if (input.paymentMode === 'installments')
      writeInstallments({ ...ctx, db: tx as unknown as AppContext['db'] }, id, input.installments!);
    updatePatientRow(tx, patientId, { lastUsedAt: now });
  });
  return { ok: true, id };
}

/** Divide le ripartizioni dei pagamenti del percorso tra le sue voci e quelle di altre sedute. */
function splitAllocations<T extends { paymentId: string; itemId: string; amountCents: number }>(
  allocations: readonly T[],
  items: readonly { itemId: string }[],
): { own: T[]; elsewhere: Map<string, number> } {
  const ids = new Set(items.map((i) => i.itemId));
  const elsewhere = new Map<string, number>();
  for (const a of allocations)
    if (!ids.has(a.itemId))
      elsewhere.set(a.paymentId, (elsewhere.get(a.paymentId) ?? 0) + a.amountCents);
  return { own: allocations.filter((a) => ids.has(a.itemId)), elsewhere };
}

/**
 * Riconciliazione dei pagamenti del percorso (docs/04 §5.4): le voci con residuo, in ordine di
 * data, vengono coperte dai pagamenti del percorso in ordine di incasso; si applica solo la
 * differenza rispetto alle ripartizioni salvate. Per i percorsi "a seduta" non fa nulla, salvo
 * anticipi occasionali registrati sul percorso (RF-PIA-06 CA2).
 */
export function reconcilePlan(ctx: AppContext, planId: string): void {
  // Un percorso concluso o interrotto non ridistribuisce più: il disponibile è credito.
  if (getPlan(ctx.db, planId)?.status !== 'active') return;
  const payments = planPayments(ctx.db, planId);
  const allocations = planPaymentAllocations(ctx.db, planId);
  if (payments.length === 0 && allocations.length === 0) return;
  const items = planItems(ctx.db, planId);
  // Quote usate altrove come credito, quando il percorso era chiuso: restano dove sono.
  const { own: current, elsewhere } = splitAllocations(allocations, items);
  const others = coveredByOthers(
    ctx.db,
    planId,
    items.map((i) => i.itemId),
  );
  const desired = planCoverage(
    items.map((i) => ({
      id: i.itemId,
      startAt: i.startAt,
      dueCents: i.dueCents,
      coveredByOthersCents: others.get(i.itemId) ?? 0,
    })),
    payments.map((p) => ({
      id: p.id,
      paidOn: p.paidOn,
      amountCents: p.amountCents - (elsewhere.get(p.id) ?? 0),
      createdAt: p.createdAt,
    })),
  );
  const diff = diffAllocations(current, desired);
  const now = ctx.now().toISOString();
  const byKey = new Map(current.map((c) => [`${c.paymentId}|${c.itemId}`, c.id]));
  for (const r of diff.remove) deleteAllocationPair(ctx.db, r.paymentId, r.itemId);
  for (const u of diff.update)
    setAllocationAmount(ctx.db, byKey.get(`${u.paymentId}|${u.itemId}`)!, u.amountCents, now);
  insertAllocations(
    ctx.db,
    diff.create.map((c) => ({
      id: ctx.newId(),
      paymentId: c.paymentId,
      appointmentItemId: c.itemId,
      amountCents: c.amountCents,
      createdAt: now,
      updatedAt: now,
    })),
  );
}

export interface GenerationPreviewItem extends GeneratedSession {
  treatmentName: string;
  sessionsCount: number;
  /** Altri appuntamenti nello stesso orario: solo informativo, le sovrapposizioni sono ammesse. */
  overlapping: number;
}

/** Anteprima della generazione (RF-PIA-02 CA3/CA4): tutte le sedute o le prossime `limit`. */
export function previewGeneration(
  ctx: AppContext,
  planId: string,
  options: {
    fromOn: LocalDate;
    slots: WeeklySlot[];
    limit?: number;
    /** Orari dei convenzionati (archivio separato dal database): occupano anche loro l'orario. */
    externalBusy?: readonly { startAt: string; endAt: string }[];
  },
): GenerationPreviewItem[] {
  const lines = planLines(ctx.db, planId);
  const used: Record<string, number> = {};
  for (const i of planItems(ctx.db, planId)) used[i.lineId] = (used[i.lineId] ?? 0) + 1;
  const sessions = generatePlanSessions({
    lines,
    alreadyUsed: used,
    fromOn: options.fromOn,
    slots: options.slots,
    ...(options.limit ? { limit: options.limit } : {}),
  });
  if (sessions.length === 0) return [];
  const from = sessions[0]!.startAt;
  const to = sessions.at(-1)!.endAt;
  // Anche gli appuntamenti esterni / convenzionati occupano l'orario (solo informativo).
  const existing = [
    ...listAppointmentsBetween(ctx.db, from, to),
    ...(options.externalBusy ?? []).filter((x) => x.startAt < to && x.endAt > from),
  ];
  const byLine = new Map(lines.map((l) => [l.id, l]));
  return sessions.map((s) => ({
    ...s,
    treatmentName: byLine.get(s.lineId)!.treatmentName,
    sessionsCount: byLine.get(s.lineId)!.sessionsCount,
    overlapping: existing.filter((a) => a.startAt < s.endAt && a.endAt > s.startAt).length,
  }));
}

/**
 * Crea in calendario le sedute scelte nell'anteprima, in un'unica transazione (RF-PIA-02 CA6):
 * una prestazione per appuntamento, prezzo concordato della riga. Salva lo schema settimanale
 * per "Genera le successive" e riconcilia i pagamenti del percorso.
 */
export function generateAppointments(
  ctx: AppContext,
  planId: string,
  sessions: readonly Pick<
    GeneratedSession,
    'startAt' | 'endAt' | 'lineId' | 'treatmentTypeId' | 'dueCents'
  >[],
  slots: WeeklySlot[],
): { ok: true; created: number } | { ok: false; reason: 'not_found' | 'not_active' } {
  const plan = getPlan(ctx.db, planId);
  if (!plan) return { ok: false, reason: 'not_found' };
  if (plan.status !== 'active') return { ok: false, reason: 'not_active' };
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    for (const s of sessions) {
      const appointmentId = ctx.newId();
      insertAppointment(tx, {
        id: appointmentId,
        patientId: plan.patientId,
        startAt: s.startAt,
        endAt: s.endAt,
        source: 'plan',
        createdAt: now,
        updatedAt: now,
      });
      insertAppointmentItems(tx, [
        {
          id: ctx.newId(),
          appointmentId,
          treatmentTypeId: s.treatmentTypeId,
          planLineId: s.lineId,
          dueCents: s.dueCents,
          position: 0,
          createdAt: now,
          updatedAt: now,
        },
      ]);
    }
    updatePlanRow(tx, planId, { scheduleRule: JSON.stringify(slots), updatedAt: now });
    reconcilePlan(c, planId);
  });
  return { ok: true, created: sessions.length };
}

export interface PlanDetail {
  plan: PlanRow;
  lines: PlanLineView[];
  progress: PlanProgress;
  totalCents: number;
  /** Versato sul percorso più quanto pagato direttamente sulle sue sedute. */
  paidCents: number;
  /** Pagamenti del percorso non ancora usati da sedute (RF-PAG-05 CA1). */
  availableCents: number;
  installments: InstallmentStatus[];
  installmentsOpen: { overdue: number; future: number };
  nextInstallment: InstallmentStatus | null;
  /**
   * Quanto resta da versare, per scadenza: le rate non coperte o, per l'anticipato, tutto il
   * residuo alla data di inizio (docs/04 §4). Vuoto per i percorsi a seduta.
   */
  dues: { dueOn: LocalDate; openCents: number; overdue: boolean }[];
  /** Totale del percorso meno somma delle rate: se diverso da 0 si propone il ricalcolo (CA4). */
  installmentsGapCents: number;
  /** La modalità si cambia solo senza incassi (RF-PIA-05 CA4). */
  canChangeMode: boolean;
  payments: ReturnType<typeof planPayments>;
  savedSlots: WeeklySlot[];
}

export function planDetail(ctx: AppContext, planId: string): PlanDetail | undefined {
  return planDetails(ctx, [planId]).get(planId);
}

/** Dettaglio di più percorsi con poche query in tutto (elenco "da incassare", resoconti). */
export function planDetails(ctx: AppContext, planIds: readonly string[]): Map<string, PlanDetail> {
  const today = instantToLocalDate(ctx.now());
  return new Map(
    [...planDataFor(ctx.db, planIds).values()].map((data) => [
      data.plan.id,
      computePlanDetail(data, today),
    ]),
  );
}

function computePlanDetail(data: PlanData, today: LocalDate): PlanDetail {
  const { plan, lines, items, payments, allocations } = data;
  const totalCents = planTotal(lines);
  const { elsewhere } = splitAllocations(allocations, items);
  const paidCents =
    sum(payments.map((p) => p.amountCents)) -
    sum([...elsewhere.values()]) +
    sum([...data.coveredByOthers.values()]);
  const installments = installmentStatuses(
    data.installments.map((i) => ({
      number: i.number,
      dueOn: i.dueOn,
      amountCents: i.amountCents,
    })),
    paidCents,
    today,
  );
  let savedSlots: WeeklySlot[] = [];
  try {
    savedSlots = plan.scheduleRule ? (JSON.parse(plan.scheduleRule) as WeeklySlot[]) : [];
  } catch {
    savedSlots = [];
  }
  return {
    plan,
    lines,
    progress: planProgress(lines, items),
    totalCents,
    paidCents,
    availableCents: availableOnPlan(
      payments.map((p) => ({
        id: p.id,
        paidOn: p.paidOn,
        amountCents: p.amountCents,
        createdAt: p.createdAt,
      })),
      allocations,
    ),
    installments,
    installmentsOpen: installmentBalance(installments),
    nextInstallment: nextInstallmentToPay(installments),
    dues:
      plan.paymentMode === 'upfront'
        ? [
            {
              dueOn: plan.startOn,
              openCents: Math.max(0, totalCents - paidCents),
              overdue: plan.startOn < today,
            },
          ]
        : installments.map((i) => ({
            dueOn: i.dueOn,
            openCents: i.amountCents - i.coveredCents,
            overdue: i.state === 'overdue',
          })),
    installmentsGapCents:
      plan.status === 'active' && plan.paymentMode === 'installments'
        ? totalCents - sum(installments.map((i) => i.amountCents))
        : 0,
    canChangeMode: plan.status === 'active' && payments.length === 0 && paidCents === 0,
    payments,
    savedSlots,
  };
}

export function patientPlans(ctx: AppContext, patientId: string): PlanDetail[] {
  const plans = listPatientPlans(ctx.db, patientId);
  const details = planDetails(
    ctx,
    plans.map((p) => p.id),
  );
  return plans.map((p) => details.get(p.id)).filter((d): d is PlanDetail => !!d);
}

export type PlanPaymentResult =
  | { ok: true; id: string }
  | { ok: false; errors: ('amount_invalid' | 'date_invalid' | 'not_found')[] };

/**
 * Anticipo o rata registrati sul percorso (RF-PAG-05, RF-PIA-07 CA3): solo l'annotazione di un
 * incasso già ricevuto. Copre le sedute del percorso in ordine di data.
 */
export function recordPlanPayment(
  ctx: AppContext,
  planId: string,
  input: { amountCents: number; paidOn: LocalDate; method?: PaymentMethod; notes?: string | null },
): PlanPaymentResult {
  const plan = getPlan(ctx.db, planId);
  if (!plan) return { ok: false, errors: ['not_found'] };
  const errors: ('amount_invalid' | 'date_invalid')[] = [];
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) errors.push('amount_invalid');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) errors.push('date_invalid');
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    insertPayment(tx, {
      id,
      patientId: plan.patientId,
      planId,
      amountCents: input.amountCents,
      paidOn: input.paidOn,
      method: input.method ?? lastPaymentMethod(tx) ?? 'cash',
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    });
    reconcilePlan(c, planId);
  });
  return { ok: true, id };
}

export type PlanPaymentUpdateResult =
  | { ok: true; id: string }
  | { ok: false; errors: ('amount_invalid' | 'date_invalid' | 'below_used' | 'not_found')[] };

/**
 * Corregge un incasso registrato sul percorso (RF-PAG-06): le coperture si ricalcolano da sole.
 * L'importo non può scendere sotto le quote che non si possono spostare: quelle usate come credito
 * su altre sedute e, a percorso chiuso, quelle già sulle sue sedute.
 */
export function updatePlanPayment(
  ctx: AppContext,
  paymentId: string,
  input: { amountCents: number; paidOn: LocalDate; method: PaymentMethod; notes?: string | null },
): PlanPaymentUpdateResult {
  const row = getPayment(ctx.db, paymentId);
  const plan = row?.planId ? getPlan(ctx.db, row.planId) : undefined;
  if (!row || !plan) return { ok: false, errors: ['not_found'] };
  const errors: ('amount_invalid' | 'date_invalid' | 'below_used')[] = [];
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) errors.push('amount_invalid');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) errors.push('date_invalid');
  const mine = planPaymentAllocations(ctx.db, plan.id).filter((a) => a.paymentId === paymentId);
  const { elsewhere } = splitAllocations(mine, planItems(ctx.db, plan.id));
  const fixed =
    plan.status === 'active'
      ? (elsewhere.get(paymentId) ?? 0)
      : sum(mine.map((a) => a.amountCents));
  if (errors.length === 0 && input.amountCents < fixed) errors.push('below_used');
  if (errors.length) return { ok: false, errors };
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    updatePaymentRow(tx, paymentId, {
      amountCents: input.amountCents,
      paidOn: input.paidOn,
      method: input.method,
      ...(input.notes === undefined ? {} : { notes: input.notes?.trim() || null }),
      updatedAt: ctx.now().toISOString(),
    });
    reconcilePlan(c, plan.id);
  });
  return { ok: true, id: paymentId };
}

export function deletePlanPayment(ctx: AppContext, paymentId: string): boolean {
  const row = getPayment(ctx.db, paymentId);
  if (!row?.planId) return false;
  const planId = row.planId;
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    deletePaymentRow(tx, paymentId);
    reconcilePlan(c, planId);
  });
  return true;
}

export interface ItemPlanInfo {
  planId: string;
  title: string;
  number: number;
  of: number;
  /** Percorso in corso anticipato o a rate: la seduta non si paga da sola (RF-PIA-06 CA1). */
  paidOnPlan: boolean;
}

/** "Seduta 4 di 10" e modalità di pagamento per le voci di un appuntamento (RF-PIA-04 CA1). */
export function itemsPlanInfo(
  ctx: AppContext,
  items: readonly { id: string; planLineId: string | null }[],
): Map<string, ItemPlanInfo> {
  const out = new Map<string, ItemPlanInfo>();
  const byPlan = new Map<string, { id: string; planLineId: string }[]>();
  for (const item of items) {
    if (!item.planLineId) continue;
    const planId = planIdOfLine(ctx.db, item.planLineId);
    if (!planId) continue;
    byPlan.set(planId, [
      ...(byPlan.get(planId) ?? []),
      { id: item.id, planLineId: item.planLineId },
    ]);
  }
  for (const [planId, own] of byPlan) {
    const plan = getPlan(ctx.db, planId)!;
    const lines = planLines(ctx.db, planId);
    const numbers = sessionNumbers(planItems(ctx.db, planId));
    for (const item of own)
      out.set(item.id, {
        planId,
        title: plan.title,
        number: numbers.get(item.id) ?? 0,
        of: lines.find((l) => l.id === item.planLineId)?.sessionsCount ?? 0,
        paidOnPlan: plan.status === 'active' && plan.paymentMode !== 'per_session',
      });
  }
  return out;
}

export interface ActivePlanLine {
  lineId: string;
  planId: string;
  planTitle: string;
  paymentMode: PlanRow['paymentMode'];
  treatmentTypeId: string;
  treatmentName: string;
  color: string;
  sessionsCount: number;
  agreedPriceCents: number;
  durationMin: number;
  /** Sedute già associate (svolte + prenotate). */
  used: number;
}

/**
 * Prestazioni dei percorsi in corso del paziente, da proporre nel nuovo appuntamento
 * (RF-PIA-03 CA1), con quante sedute sono già associate.
 */
export function activeLinesForPatient(ctx: AppContext, patientId: string): ActivePlanLine[] {
  const lines = activePlanLinesOfPatient(ctx.db, patientId);
  const used = usedByLine(
    ctx.db,
    lines.map((l) => l.lineId),
  );
  return lines.map((l) => ({ ...l, used: used.get(l.lineId) ?? 0 }));
}

/**
 * Aggiunge sedute a una riga (RF-PIA-05 CA1): il numero si può sempre aumentare, anche a ciclo
 * finito; un percorso concluso torna in corso. La modifica viene registrata.
 */
export function addSessionsToLine(ctx: AppContext, lineId: string, count: number): boolean {
  const owner = planLineOwner(ctx.db, lineId);
  if (!owner || !Number.isInteger(count) || count < 1 || count > 200) return false;
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    updatePlanLineRow(tx, lineId, { sessionsCount: owner.sessionsCount + count, updatedAt: now });
    insertPlanChange(tx, {
      id: ctx.newId(),
      planId: owner.planId,
      planLineId: lineId,
      field: 'sessions_count',
      oldValue: String(owner.sessionsCount),
      newValue: String(owner.sessionsCount + count),
      changedAt: now,
    });
    if (owner.status === 'completed')
      updatePlanRow(tx, owner.planId, { status: 'active', closedAt: null, updatedAt: now });
    reconcilePlan(c, owner.planId);
  });
  return true;
}

/**
 * "Nuovo ciclo": un nuovo percorso con le stesse prestazioni, sedute, prezzi concordati e
 * modalità di pagamento, dalla data indicata. Per le rate si propongono lo stesso numero e la stessa
 * cadenza, dalla data di inizio. Il percorso precedente resta com'è, con il suo storico.
 */
export function renewPlan(ctx: AppContext, planId: string, startOn: LocalDate): PlanSaveResult {
  const plan = getPlan(ctx.db, planId);
  if (!plan) return { ok: false, errors: ['patient_not_found'] };
  const lines = planLines(ctx.db, planId);
  const input: PlanInput = {
    title: plan.title,
    startOn,
    weeklyFrequency: plan.weeklyFrequency,
    paymentMode: plan.paymentMode,
    installmentCadence: plan.installmentCadence,
    notes: plan.notes,
    lines: lines.map((l) => ({
      treatmentTypeId: l.treatmentTypeId,
      sessionsCount: l.sessionsCount,
      agreedPriceCents: l.agreedPriceCents,
      durationMin: l.durationMin,
    })),
  };
  if (plan.paymentMode === 'installments') {
    const total = planTotal(lines);
    input.installments = proposeInstallments(
      total,
      Math.max(2, plan.installmentCount ?? 2),
      parseCadence(plan.installmentCadence),
      startOn,
    ).map((i) => ({ dueOn: i.dueOn, amountCents: i.amountCents }));
  }
  const r = createPlan(ctx, plan.patientId, input);
  if (r.ok && plan.scheduleRule) updatePlanRow(ctx.db, r.id, { scheduleRule: plan.scheduleRule });
  return r;
}

export type ClosePlanResult =
  | { ok: true; deletedSessions: number; cancelledInstallments: number; creditCents: number }
  | { ok: false; reason: 'not_found' | 'not_active' };

/** Sedute future ancora programmate: il numero si mostra nella conferma di interruzione. */
export function futureSessionsOfPlan(ctx: AppContext, planId: string): number {
  return futureScheduledPlanItems(ctx.db, planId, ctx.now().toISOString()).length;
}

/**
 * Chiude il percorso come concluso o interrotto (RF-PIA-08). Interrompendo si eliminano le sedute
 * future ancora programmate (le voci, o l'intero appuntamento se aveva solo quella). Le rate non
 * ancora scadute si annullano; il versato non usato da sedute resta come credito del paziente.
 */
export function closePlan(
  ctx: AppContext,
  planId: string,
  how: 'completed' | 'interrupted',
): ClosePlanResult {
  const plan = getPlan(ctx.db, planId);
  if (!plan) return { ok: false, reason: 'not_found' };
  if (plan.status !== 'active') return { ok: false, reason: 'not_active' };
  const now = ctx.now();
  const nowIso = now.toISOString();
  let deletedSessions = 0;
  let cancelledInstallments = 0;
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    if (how === 'interrupted') {
      for (const f of futureScheduledPlanItems(tx, planId, nowIso)) {
        if (f.itemsInAppointment <= 1) deleteAppointmentRow(tx, f.appointmentId);
        else deleteAppointmentItemRow(tx, f.itemId);
        deletedSessions++;
      }
      // Con le sedute eliminate, il versato si ridistribuisce sulle sedute rimaste, poi si chiude.
      reconcilePlan(c, planId);
    }
    cancelledInstallments = cancelInstallmentsAfter(tx, planId, instantToLocalDate(now), nowIso);
    updatePlanRow(tx, planId, { status: how, closedAt: nowIso, updatedAt: nowIso });
    insertPlanChange(tx, {
      id: ctx.newId(),
      planId,
      field: 'status',
      oldValue: 'active',
      newValue: how,
      changedAt: nowIso,
    });
  });
  return {
    ok: true,
    deletedSessions,
    cancelledInstallments,
    creditCents: planDetail(ctx, planId)?.availableCents ?? 0,
  };
}

/** Riapre un percorso concluso o interrotto (RF-PIA-08 CA3). */
export function reopenPlan(ctx: AppContext, planId: string): boolean {
  const plan = getPlan(ctx.db, planId);
  if (!plan || plan.status === 'active') return false;
  const nowIso = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    updatePlanRow(tx, planId, { status: 'active', closedAt: null, updatedAt: nowIso });
    insertPlanChange(tx, {
      id: ctx.newId(),
      planId,
      field: 'status',
      oldValue: plan.status,
      newValue: 'active',
      changedAt: nowIso,
    });
    reconcilePlan(c, planId);
  });
  return true;
}

export type LineEditResult =
  | { ok: true; repricedSessions: number }
  | { ok: false; reason: 'not_found' | 'below_used' | 'invalid' };

/**
 * Modifica una riga (RF-PIA-05): il numero di sedute si può ridurre fino a svolte + prenotate e
 * sempre aumentare; il nuovo prezzo concordato vale per le sedute future non ancora pagate solo se
 * richiesto (CA3), mai per quelle svolte. Ogni cambio finisce nello storico (CA5).
 */
export function updatePlanLine(
  ctx: AppContext,
  lineId: string,
  input: { sessionsCount: number; agreedPriceCents: number; applyToFutureUnpaid: boolean },
): LineEditResult {
  const owner = planLineOwner(ctx.db, lineId);
  if (!owner) return { ok: false, reason: 'not_found' };
  if (
    !Number.isInteger(input.sessionsCount) ||
    input.sessionsCount < 1 ||
    input.sessionsCount > 200 ||
    !Number.isInteger(input.agreedPriceCents) ||
    input.agreedPriceCents < 0
  )
    return { ok: false, reason: 'invalid' };
  const used = usedByLine(ctx.db, [lineId]).get(lineId) ?? 0;
  if (input.sessionsCount < used) return { ok: false, reason: 'below_used' };
  const line = planLines(ctx.db, owner.planId).find((l) => l.id === lineId)!;
  const nowIso = ctx.now().toISOString();
  let repricedSessions = 0;
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    const log = (field: string, oldValue: number, newValue: number) =>
      insertPlanChange(tx, {
        id: ctx.newId(),
        planId: owner.planId,
        planLineId: lineId,
        field,
        oldValue: String(oldValue),
        newValue: String(newValue),
        changedAt: nowIso,
      });
    if (input.sessionsCount !== line.sessionsCount)
      log('sessions_count', line.sessionsCount, input.sessionsCount);
    if (input.agreedPriceCents !== line.agreedPriceCents) {
      log('agreed_price_cents', line.agreedPriceCents, input.agreedPriceCents);
      if (input.applyToFutureUnpaid)
        for (const item of futureUnpaidItemsOfLine(tx, lineId, nowIso)) {
          updateAppointmentItemRow(tx, item.itemId, {
            dueCents: input.agreedPriceCents,
            updatedAt: nowIso,
          });
          repricedSessions++;
        }
    }
    updatePlanLineRow(tx, lineId, {
      sessionsCount: input.sessionsCount,
      agreedPriceCents: input.agreedPriceCents,
      updatedAt: nowIso,
    });
    reconcilePlan(c, owner.planId);
  });
  return { ok: true, repricedSessions };
}

export type PlanEditResult =
  { ok: true } | { ok: false; reason: 'not_found' | 'not_active' | 'invalid' | 'duplicate' };

/** Aggiunge una prestazione a un percorso in corso, in coda alle altre (RF-PIA-05 CA2). */
export function addPlanLine(ctx: AppContext, planId: string, line: PlanLineInput): PlanEditResult {
  const plan = getPlan(ctx.db, planId);
  if (!plan) return { ok: false, reason: 'not_found' };
  if (plan.status !== 'active') return { ok: false, reason: 'not_active' };
  const lines = planLines(ctx.db, planId);
  if (lines.some((l) => l.treatmentTypeId === line.treatmentTypeId))
    return { ok: false, reason: 'duplicate' };
  const errors = validatePlan({
    title: plan.title,
    startOn: plan.startOn,
    weeklyFrequency: plan.weeklyFrequency,
    paymentMode: 'per_session',
    lines: [line],
  });
  if (errors.length) return { ok: false, reason: 'invalid' };
  const now = ctx.now().toISOString();
  const id = ctx.newId();
  ctx.db.transaction((tx) => {
    insertPlanLines(tx, [
      {
        id,
        planId,
        treatmentTypeId: line.treatmentTypeId,
        sessionsCount: line.sessionsCount,
        agreedPriceCents: line.agreedPriceCents,
        durationMin: line.durationMin,
        position: Math.max(-1, ...lines.map((l) => l.position)) + 1,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    insertPlanChange(tx, {
      id: ctx.newId(),
      planId,
      planLineId: id,
      field: 'line_added',
      newValue: planLines(tx, planId).find((l) => l.id === id)!.treatmentName,
      changedAt: now,
    });
  });
  return { ok: true };
}

/** Toglie una prestazione senza sedute associate; l'ultima rimasta non si toglie (CA2). */
export function removePlanLine(
  ctx: AppContext,
  lineId: string,
): { ok: true } | { ok: false; reason: 'not_found' | 'not_active' | 'in_use' | 'last_line' } {
  const owner = planLineOwner(ctx.db, lineId);
  if (!owner) return { ok: false, reason: 'not_found' };
  if (owner.status !== 'active') return { ok: false, reason: 'not_active' };
  if ((usedByLine(ctx.db, [lineId]).get(lineId) ?? 0) > 0) return { ok: false, reason: 'in_use' };
  const lines = planLines(ctx.db, owner.planId);
  if (lines.length <= 1) return { ok: false, reason: 'last_line' };
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    deletePlanLineRow(tx, lineId);
    insertPlanChange(tx, {
      id: ctx.newId(),
      planId: owner.planId,
      field: 'line_removed',
      oldValue: lines.find((l) => l.id === lineId)!.treatmentName,
      changedAt: now,
    });
  });
  return { ok: true };
}

/**
 * Cambia la modalità di pagamento (RF-PIA-05 CA4): solo se sul percorso e sulle sue sedute non c'è
 * ancora nessun incasso.
 */
export function changePaymentMode(
  ctx: AppContext,
  planId: string,
  mode: PlanPaymentMode,
  installments: readonly { dueOn: LocalDate; amountCents: number }[] = [],
  cadence = 'monthly',
):
  | { ok: true }
  | { ok: false; reason: 'not_found' | 'not_active' | 'has_payments' | InstallmentsError } {
  const d = planDetail(ctx, planId);
  if (!d) return { ok: false, reason: 'not_found' };
  if (d.plan.status !== 'active') return { ok: false, reason: 'not_active' };
  if (!d.canChangeMode) return { ok: false, reason: 'has_payments' };
  if (mode === 'installments') {
    const error = validateInstallments(installments, d.totalCents);
    if (error) return { ok: false, reason: error };
  }
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    writeInstallments(
      { ...ctx, db: tx as unknown as AppContext['db'] },
      planId,
      mode === 'installments' ? installments : [],
    );
    updatePlanRow(tx, planId, {
      paymentMode: mode,
      installmentCount: mode === 'installments' ? installments.length : null,
      installmentCadence: mode === 'installments' ? cadence : null,
      updatedAt: now,
    });
    if (mode !== d.plan.paymentMode)
      insertPlanChange(tx, {
        id: ctx.newId(),
        planId,
        field: 'payment_mode',
        oldValue: d.plan.paymentMode,
        newValue: mode,
        changedAt: now,
      });
  });
  return { ok: true };
}

/** Salva importi e scadenze delle rate modificati a mano o ricalcolati (RF-PIA-07 CA1, CA4). */
export function setInstallments(
  ctx: AppContext,
  planId: string,
  list: readonly { dueOn: LocalDate; amountCents: number }[],
): { ok: true } | { ok: false; reason: 'not_found' | 'not_active' | InstallmentsError } {
  const plan = getPlan(ctx.db, planId);
  if (!plan || plan.paymentMode !== 'installments') return { ok: false, reason: 'not_found' };
  if (plan.status !== 'active') return { ok: false, reason: 'not_active' };
  const error = validateInstallments(list, planTotal(planLines(ctx.db, planId)), 1);
  if (error) return { ok: false, reason: error };
  ctx.db.transaction((tx) => {
    writeInstallments({ ...ctx, db: tx as unknown as AppContext['db'] }, planId, list);
    updatePlanRow(tx, planId, {
      installmentCount: Math.max(2, list.length),
      updatedAt: ctx.now().toISOString(),
    });
  });
  return { ok: true };
}

export function planChanges(ctx: AppContext, planId: string) {
  return planHistory(ctx.db, planId);
}
