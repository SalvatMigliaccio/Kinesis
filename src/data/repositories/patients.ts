/**
 * Repository dei pazienti (RF-PAZ). Solo accesso ai dati: le regole stanno nel dominio e nei casi d'uso.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  isNotNull,
  isNull,
  like,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { searchTokens } from '../../domain/patients';
import { appointment, document, patient, payment, treatmentPlan } from '../schema';
import type { DbOrTx } from '../types';

export type PatientRow = typeof patient.$inferSelect;
export type NewPatientRow = typeof patient.$inferInsert;

export type PatientFilter = 'active' | 'archived' | 'all';

export interface ListPatientsOptions {
  filter?: PatientFilter;
  query?: string;
  limit?: number;
}

export function listPatients(db: DbOrTx, opts: ListPatientsOptions = {}): PatientRow[] {
  const where: SQL[] = [];
  const filter = opts.filter ?? 'active';
  if (filter === 'active') where.push(isNull(patient.archivedAt));
  if (filter === 'archived') where.push(isNotNull(patient.archivedAt));
  for (const token of searchTokens(opts.query ?? '')) {
    where.push(like(patient.searchKey, `%${token.replace(/[%_]/g, '')}%`));
  }
  const q = db
    .select()
    .from(patient)
    .where(where.length ? and(...where) : undefined)
    // Con una ricerca, prima i più recenti (RF-PAZ-04 CA5); altrimenti in ordine alfabetico.
    .orderBy(
      ...(opts.query?.trim()
        ? [
            desc(sql`coalesce(${patient.lastUsedAt}, '')`),
            asc(patient.lastName),
            asc(patient.firstName),
          ]
        : [asc(patient.lastName), asc(patient.firstName)]),
    );
  return (opts.limit ? q.limit(opts.limit) : q).all();
}

/** Pazienti attivi usati di recente, in cima alla scelta del paziente (RF-CAL-05). */
export function listRecentPatients(db: DbOrTx, limit = 6): PatientRow[] {
  return db
    .select()
    .from(patient)
    .where(and(isNull(patient.archivedAt), isNotNull(patient.lastUsedAt)))
    .orderBy(desc(patient.lastUsedAt))
    .limit(limit)
    .all();
}

export function countPatients(db: DbOrTx, filter: PatientFilter = 'active'): number {
  const where =
    filter === 'active'
      ? isNull(patient.archivedAt)
      : filter === 'archived'
        ? isNotNull(patient.archivedAt)
        : undefined;
  return db.select({ n: count() }).from(patient).where(where).get()?.n ?? 0;
}

export function getPatient(db: DbOrTx, id: string): PatientRow | undefined {
  return db.select().from(patient).where(eq(patient.id, id)).get();
}

export function insertPatient(db: DbOrTx, row: NewPatientRow): void {
  db.insert(patient).values(row).run();
}

export function updatePatientRow(db: DbOrTx, id: string, values: Partial<NewPatientRow>): void {
  db.update(patient).set(values).where(eq(patient.id, id)).run();
}

export function deletePatientRow(db: DbOrTx, id: string): void {
  db.delete(patient).where(eq(patient.id, id)).run();
}

/** Storico che impedisce la cancellazione fisica (RF-PAZ-03, §5.6 del modello dati). */
export function patientHistoryCounts(db: DbOrTx, id: string) {
  const one = (
    table: typeof appointment | typeof payment | typeof treatmentPlan | typeof document,
  ) => db.select({ n: count() }).from(table).where(eq(table.patientId, id)).get()?.n ?? 0;
  return {
    appointments: one(appointment),
    payments: one(payment),
    plans: one(treatmentPlan),
    documents: one(document),
  };
}

export function hasFutureAppointments(db: DbOrTx, id: string, nowIso: string): number {
  return (
    db
      .select({ n: count() })
      .from(appointment)
      .where(
        and(
          eq(appointment.patientId, id),
          eq(appointment.status, 'scheduled'),
          sql`${appointment.startAt} >= ${nowIso}`,
        ),
      )
      .get()?.n ?? 0
  );
}

/** Possibili duplicati: stesso nome e cognome, oppure stesso telefono o codice fiscale (RF-PAZ-07). */
export function findDuplicatePatients(
  db: DbOrTx,
  p: { firstName: string; lastName: string; phoneE164: string | null; taxCode: string | null },
  excludeId?: string,
): PatientRow[] {
  const conditions: SQL[] = [
    and(
      sql`lower(trim(${patient.firstName})) = ${p.firstName.trim().toLowerCase()}`,
      sql`lower(trim(${patient.lastName})) = ${p.lastName.trim().toLowerCase()}`,
    )!,
  ];
  if (p.phoneE164) conditions.push(eq(patient.phoneE164, p.phoneE164));
  if (p.taxCode) conditions.push(eq(patient.taxCode, p.taxCode));
  return db
    .select()
    .from(patient)
    .where(and(or(...conditions), excludeId ? ne(patient.id, excludeId) : undefined))
    .limit(5)
    .all();
}
