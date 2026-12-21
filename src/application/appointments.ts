/** Casi d'uso degli appuntamenti (RF-CAL-05, 08, 09, 11, 14, 15, 17). */
import {
  canDrag,
  endFromDuration,
  pastScheduled,
  validateAppointment,
  type AppointmentError,
  type AppointmentInput,
  type AppointmentStatus,
} from '../domain/appointments';
import {
  allocatedOnAppointment,
  deleteAppointmentItemRow,
  deleteAppointmentRow,
  getAppointment,
  getAppointmentItems,
  insertAppointment,
  insertAppointmentItems,
  listAppointmentsBetween,
  updateAppointmentItemRow,
  updateAppointmentRow,
  type AppointmentItemRow,
  type AppointmentRow,
} from '../data/repositories/appointments';
import { getPatient, updatePatientRow } from '../data/repositories/patients';
import {
  allocationsOfItem,
  deleteAllocationsOfItems,
  setAllocationAmount,
} from '../data/repositories/payments';
import {
  getPlan,
  insertPlanChange,
  planIdsOfItems,
  planLineOwner,
  planLines,
  updatePlanLineRow,
  usedByLine,
} from '../data/repositories/plans';
import type { AppContext } from './context';
import { reconcilePlan } from './plans';

/**
 * Dopo una modifica ai percorsi toccati: se una riga ha più sedute associate del previsto la si
 * aumenta (la seduta "conta" sempre, RF-PIA-04 CA3 e RF-PIA-05 CA1, registrando la modifica), poi
 * si riconciliano i pagamenti del percorso (ordine di copertura, voci eliminate).
 */
function planLineOwnerPlanStatus(ctx: AppContext, planId: string) {
  return getPlan(ctx.db, planId)?.status;
}

function reconcilePlans(ctx: AppContext, planIds: readonly string[]): void {
  const now = ctx.now().toISOString();
  for (const planId of new Set(planIds)) {
    if (planLineOwnerPlanStatus(ctx, planId) !== 'active') continue;
    const lines = planLines(ctx.db, planId);
    const used = usedByLine(
      ctx.db,
      lines.map((l) => l.id),
    );
    for (const line of lines) {
      const n = used.get(line.id) ?? 0;
      if (n <= line.sessionsCount) continue;
      updatePlanLineRow(ctx.db, line.id, { sessionsCount: n, updatedAt: now });
      insertPlanChange(ctx.db, {
        id: ctx.newId(),
        planId,
        planLineId: line.id,
        field: 'sessions_count',
        oldValue: String(line.sessionsCount),
        newValue: String(n),
        changedAt: now,
      });
    }
    reconcilePlan(ctx, planId);
  }
}

export type AppointmentSaveResult =
  { ok: true; id: string } | { ok: false; errors: (AppointmentError | 'not_found')[] };

function writeItems(ctx: AppContext, appointmentId: string, input: AppointmentInput, now: string) {
  insertAppointmentItems(
    ctx.db,
    input.items.map((item, position) => ({
      id: ctx.newId(),
      appointmentId,
      treatmentTypeId: item.treatmentTypeId,
      planLineId: item.planLineId ?? null,
      dueCents: item.dueCents,
      position,
      createdAt: now,
      updatedAt: now,
    })),
  );
}

function check(ctx: AppContext, input: AppointmentInput): AppointmentError[] {
  const errors = validateAppointment(input);
  if (input.patientId && !getPatient(ctx.db, input.patientId)) errors.push('patient_required');
  // Una riga di percorso vale solo per un percorso in corso dello stesso paziente, per la stessa
  // prestazione, e una sola volta per seduta.
  const lines = input.items.map((i) => i.planLineId).filter((l): l is string => !!l);
  const badLine =
    new Set(lines).size !== lines.length ||
    input.items.some((i) => {
      if (!i.planLineId) return false;
      const owner = planLineOwner(ctx.db, i.planLineId);
      return (
        !owner ||
        owner.patientId !== input.patientId ||
        owner.status !== 'active' ||
        owner.treatmentTypeId !== i.treatmentTypeId
      );
    });
  if (badLine) errors.push('plan_line_invalid');
  return errors;
}

/** Nuovo appuntamento: le sovrapposizioni sono ammesse senza conferme (RF-CAL-06 CA2). */
export function createAppointment(ctx: AppContext, input: AppointmentInput): AppointmentSaveResult {
  const errors = check(ctx, input);
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    insertAppointment(tx, {
      id,
      patientId: input.patientId,
      startAt: new Date(input.startAt).toISOString(),
      endAt: endFromDuration(input.startAt, input.durationMin),
      notes: input.notes?.trim() || null,
      source: 'staff',
      createdAt: now,
      updatedAt: now,
    });
    writeItems(c, id, input, now);
    updatePatientRow(tx, input.patientId, { lastUsedAt: now });
    reconcilePlans(c, planIdsOfItems(tx, id));
  });
  return { ok: true, id };
}

/**
 * Modifica completa (RF-CAL-08). Le voci vengono riscritte: con i pagamenti (M4) andrà
 * preservata la ripartizione delle voci rimaste uguali.
 */
export function updateAppointment(
  ctx: AppContext,
  id: string,
  input: AppointmentInput,
): AppointmentSaveResult {
  const row = getAppointment(ctx.db, id);
  if (!row) return { ok: false, errors: ['not_found'] };
  const errors = check(ctx, input);
  if (errors.length) return { ok: false, errors };
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    const c = { ...ctx, db: tx as unknown as AppContext['db'] };
    updateAppointmentRow(tx, id, {
      patientId: input.patientId,
      startAt: new Date(input.startAt).toISOString(),
      endAt: endFromDuration(input.startAt, input.durationMin),
      notes: input.notes?.trim() || null,
      updatedAt: now,
    });
    const plansBefore = planIdsOfItems(tx, id);
    keepItemsAndPayments(c, id, input, now, row.patientId !== input.patientId);
    reconcilePlans(c, [...plansBefore, ...planIdsOfItems(tx, id)]);
  });
  return { ok: true, id };
}

/**
 * Aggiorna le voci senza perdere i pagamenti (RF-CAL-08 CA3, RF-PAG-07): una voce con la stessa
 * prestazione resta la stessa riga e conserva le sue ripartizioni; se il prezzo scende sotto il
 * già pagato, la differenza torna libera sul pagamento (credito del paziente). Le voci tolte
 * liberano le loro quote; cambiando paziente, le quote del vecchio paziente tornano a lui.
 */
function keepItemsAndPayments(
  ctx: AppContext,
  appointmentId: string,
  input: AppointmentInput,
  now: string,
  patientChanged: boolean,
) {
  const existing = getAppointmentItems(ctx.db, appointmentId);
  if (patientChanged)
    deleteAllocationsOfItems(
      ctx.db,
      existing.map((e) => e.id),
    );
  const unused = [...existing];
  const toInsert: AppointmentInput['items'] = [];
  input.items.forEach((item, position) => {
    const i = unused.findIndex((e) => e.treatmentTypeId === item.treatmentTypeId);
    if (i < 0) {
      toInsert.push(item);
      return;
    }
    const [kept] = unused.splice(i, 1);
    updateAppointmentItemRow(ctx.db, kept!.id, {
      dueCents: item.dueCents,
      planLineId: item.planLineId ?? null,
      position,
      updatedAt: now,
    });
    let paid = 0;
    for (const alloc of allocationsOfItem(ctx.db, kept!.id).reverse()) {
      const allowed = Math.max(0, Math.min(alloc.amountCents, item.dueCents - paid));
      if (allowed !== alloc.amountCents) setAllocationAmount(ctx.db, alloc.id, allowed, now);
      paid += allowed;
    }
  });
  for (const gone of unused) deleteAppointmentItemRow(ctx.db, gone.id);
  const base = input.items.length - toInsert.length;
  insertAppointmentItems(
    ctx.db,
    toInsert.map((item, k) => ({
      id: ctx.newId(),
      appointmentId,
      treatmentTypeId: item.treatmentTypeId,
      planLineId: item.planLineId ?? null,
      dueCents: item.dueCents,
      position: input.items.indexOf(item) >= 0 ? input.items.indexOf(item) : base + k,
      createdAt: now,
      updatedAt: now,
    })),
  );
}

export type MoveResult =
  | { ok: true; previous: { startAt: string; endAt: string } }
  | { ok: false; reason: 'not_found' | 'done' | 'invalid' };

/** Spostamento o ridimensionamento col trascinamento (RF-CAL-09, RF-CAL-10). */
export function moveAppointment(
  ctx: AppContext,
  id: string,
  startAt: string,
  endAt: string,
  opts: { allowDone?: boolean } = {},
): MoveResult {
  const row = getAppointment(ctx.db, id);
  if (!row) return { ok: false, reason: 'not_found' };
  if (!opts.allowDone && !canDrag(row.status)) return { ok: false, reason: 'done' };
  const start = new Date(startAt).toISOString();
  const end = new Date(endAt).toISOString();
  if (!(end > start)) return { ok: false, reason: 'invalid' };
  updateAppointmentRow(ctx.db, id, {
    startAt: start,
    endAt: end,
    updatedAt: ctx.now().toISOString(),
  });
  reconcilePlans(ctx, planIdsOfItems(ctx.db, id));
  return { ok: true, previous: { startAt: row.startAt, endAt: row.endAt } };
}

/** Programmato ⇄ Svolto con un tocco (RF-CAL-11 CA1). */
export function setAppointmentStatus(
  ctx: AppContext,
  id: string,
  status: AppointmentStatus,
): boolean {
  const row = getAppointment(ctx.db, id);
  if (!row) return false;
  if (row.status === status) return true;
  const now = ctx.now().toISOString();
  updateAppointmentRow(ctx.db, id, { status, statusChangedAt: now, updatedAt: now });
  return true;
}

/** Segna svolti gli appuntamenti passati dell'intervallo (RF-CAL-14). Restituisce quanti. */
export function markPastAsDone(ctx: AppContext, fromIso: string, toIso: string): number {
  const now = ctx.now();
  const past = pastScheduled(listAppointmentsBetween(ctx.db, fromIso, toIso), now);
  ctx.db.transaction((tx) => {
    for (const a of past)
      updateAppointmentRow(tx, a.id, {
        status: 'done',
        statusChangedAt: now.toISOString(),
        updatedAt: now.toISOString(),
      });
  });
  return past.length;
}

export function countPastToMark(ctx: AppContext, fromIso: string, toIso: string): number {
  return pastScheduled(listAppointmentsBetween(ctx.db, fromIso, toIso), ctx.now()).length;
}

/** Copia completa per l'"Annulla" dopo un'eliminazione (RF-CAL-15 CA1). */
export interface DeletedAppointment {
  appointment: AppointmentRow;
  items: AppointmentItemRow[];
}

export type DeleteAppointmentResult =
  | { ok: true; snapshot: DeletedAppointment; paidCents: number }
  | { ok: false; reason: 'not_found' };

/**
 * Elimina una seduta disdetta, saltata o sbagliata (RF-CAL-15). Le eventuali quote già pagate
 * restano sul pagamento come credito del paziente (le ripartizioni si cancellano in cascata).
 * Nota: l'Annulla ripristina la seduta ma non le ripartizioni, che si rifaranno con il "Segna pagato".
 */
export function deleteAppointment(ctx: AppContext, id: string): DeleteAppointmentResult {
  const row = getAppointment(ctx.db, id);
  if (!row) return { ok: false, reason: 'not_found' };
  const items = getAppointmentItems(ctx.db, id);
  const paidCents = allocatedOnAppointment(ctx.db, id);
  const plans = planIdsOfItems(ctx.db, id);
  deleteAppointmentRow(ctx.db, id);
  reconcilePlans(ctx, plans);
  return { ok: true, snapshot: { appointment: row, items }, paidCents };
}

export function restoreAppointment(ctx: AppContext, snapshot: DeletedAppointment): void {
  if (getAppointment(ctx.db, snapshot.appointment.id)) return;
  ctx.db.transaction((tx) => {
    insertAppointment(tx, snapshot.appointment);
    insertAppointmentItems(tx, snapshot.items);
    reconcilePlans(
      { ...ctx, db: tx as unknown as AppContext['db'] },
      planIdsOfItems(tx, snapshot.appointment.id),
    );
  });
}

/** Quanto è già stato pagato su una seduta (per l'avviso prima dell'eliminazione). */
export function paidOnAppointment(ctx: AppContext, id: string): number {
  return allocatedOnAppointment(ctx.db, id);
}
