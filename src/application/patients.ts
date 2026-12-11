/**
 * Casi d'uso dei pazienti (RF-PAZ-01…07). Le scritture passano tutte da qui.
 */
import {
  buildSearchKey,
  hasErrors,
  normalizePhone,
  normalizeTaxCode,
  validatePatient,
  type PatientInput,
  type PatientValidation,
} from '../domain/patients';
import {
  deletePatientRow,
  findDuplicatePatients,
  getPatient,
  hasFutureAppointments,
  insertPatient,
  patientHistoryCounts,
  updatePatientRow,
  type PatientRow,
} from '../data/repositories/patients';
import type { AppContext } from './context';

export type SaveResult =
  | { ok: true; id: string; validation: PatientValidation }
  | { ok: false; reason: 'invalid'; validation: PatientValidation }
  | { ok: false; reason: 'duplicates'; duplicates: PatientRow[]; validation: PatientValidation }
  | { ok: false; reason: 'not_found' };

const clean = (s: string | null | undefined) => {
  const v = (s ?? '').trim();
  return v === '' ? null : v;
};

function toRow(input: PatientInput) {
  const phoneE164 = normalizePhone(input.phone) ?? null;
  const taxCode = normalizeTaxCode(input.taxCode);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  return {
    firstName,
    lastName,
    phoneE164,
    email: clean(input.email),
    taxCode,
    birthOn: clean(input.birthOn),
    address: clean(input.address),
    prescribingDoctor: clean(input.prescribingDoctor),
    privacyConsentOn: clean(input.privacyConsentOn),
    adminNotes: clean(input.adminNotes),
    searchKey: buildSearchKey({ firstName, lastName, phoneE164, taxCode }),
  };
}

/**
 * Crea un paziente. Se ci sono possibili duplicati e `confirmDuplicates` è falso, non salva e li
 * restituisce, così la UI può chiedere conferma (RF-PAZ-07).
 */
export function createPatient(
  ctx: AppContext,
  input: PatientInput,
  opts: { confirmDuplicates?: boolean } = {},
): SaveResult {
  const validation = validatePatient(input);
  if (hasErrors(validation)) return { ok: false, reason: 'invalid', validation };
  const row = toRow(input);
  if (!opts.confirmDuplicates) {
    const duplicates = findDuplicatePatients(ctx.db, row);
    if (duplicates.length) return { ok: false, reason: 'duplicates', duplicates, validation };
  }
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  insertPatient(ctx.db, { id, ...row, lastUsedAt: now, createdAt: now, updatedAt: now });
  return { ok: true, id, validation };
}

export function updatePatient(
  ctx: AppContext,
  id: string,
  input: PatientInput,
  opts: { confirmDuplicates?: boolean } = {},
): SaveResult {
  if (!getPatient(ctx.db, id)) return { ok: false, reason: 'not_found' };
  const validation = validatePatient(input);
  if (hasErrors(validation)) return { ok: false, reason: 'invalid', validation };
  const row = toRow(input);
  if (!opts.confirmDuplicates) {
    const duplicates = findDuplicatePatients(ctx.db, row, id);
    if (duplicates.length) return { ok: false, reason: 'duplicates', duplicates, validation };
  }
  updatePatientRow(ctx.db, id, { ...row, updatedAt: ctx.now().toISOString() });
  return { ok: true, id, validation };
}

/** Segna il paziente come usato di recente (ricerca, RF-PAZ-04 CA5). */
export function touchPatient(ctx: AppContext, id: string): void {
  updatePatientRow(ctx.db, id, { lastUsedAt: ctx.now().toISOString() });
}

/** Archiviazione: il paziente resta nello storico (RF-PAZ-03). Restituisce le sedute future da gestire. */
export function archivePatient(
  ctx: AppContext,
  id: string,
): { ok: boolean; futureAppointments: number } {
  if (!getPatient(ctx.db, id)) return { ok: false, futureAppointments: 0 };
  const now = ctx.now().toISOString();
  updatePatientRow(ctx.db, id, { archivedAt: now, updatedAt: now });
  return { ok: true, futureAppointments: hasFutureAppointments(ctx.db, id, now) };
}

export function unarchivePatient(ctx: AppContext, id: string): boolean {
  if (!getPatient(ctx.db, id)) return false;
  updatePatientRow(ctx.db, id, { archivedAt: null, updatedAt: ctx.now().toISOString() });
  return true;
}

export type DeleteResult = { ok: true } | { ok: false; reason: 'has_history' | 'not_found' };

/** Cancellazione definitiva solo senza storico; altrimenti va archiviato (RF-PAZ-03 CA1–CA2). */
export function deletePatient(ctx: AppContext, id: string): DeleteResult {
  if (!getPatient(ctx.db, id)) return { ok: false, reason: 'not_found' };
  const h = patientHistoryCounts(ctx.db, id);
  if (h.appointments + h.payments + h.plans + h.documents > 0)
    return { ok: false, reason: 'has_history' };
  deletePatientRow(ctx.db, id);
  return { ok: true };
}
