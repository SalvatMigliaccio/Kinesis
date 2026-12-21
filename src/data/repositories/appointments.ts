/** Repository degli appuntamenti e delle loro voci (RF-CAL). */
import { and, asc, count, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm';

import type { AppointmentStatus } from '../../domain/appointments';
import { appointment, appointmentItem, patient, paymentAllocation, treatmentType } from '../schema';
import type { DbOrTx } from '../types';

export type AppointmentRow = typeof appointment.$inferSelect;
export type NewAppointmentRow = typeof appointment.$inferInsert;
export type AppointmentItemRow = typeof appointmentItem.$inferSelect;
export type NewAppointmentItemRow = typeof appointmentItem.$inferInsert;

export interface AppointmentItemView {
  id: string;
  treatmentTypeId: string;
  treatmentName: string;
  color: string;
  dueCents: number;
  /** Già ripartito sulla voce dai pagamenti registrati (RF-PAG). */
  paidCents: number;
  planLineId: string | null;
}

/** Appuntamento pronto per il calendario: con il paziente e le voci in ordine. */
export interface AppointmentView {
  id: string;
  patientId: string;
  firstName: string;
  lastName: string;
  phoneE164: string | null;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  notes: string | null;
  /** Quando è stato aperto il promemoria WhatsApp (RF-PRO-03 CA2). */
  reminderOpenedAt: string | null;
  items: AppointmentItemView[];
}

function attachItems(db: DbOrTx, rows: Omit<AppointmentView, 'items'>[]): AppointmentView[] {
  if (rows.length === 0) return [];
  const items = db
    .select({
      id: appointmentItem.id,
      appointmentId: appointmentItem.appointmentId,
      treatmentTypeId: appointmentItem.treatmentTypeId,
      treatmentName: treatmentType.name,
      color: treatmentType.color,
      dueCents: appointmentItem.dueCents,
      paidCents: sql<number>`coalesce((select sum(pa.amount_cents) from payment_allocation pa where pa.appointment_item_id = ${appointmentItem.id}), 0)`,
      planLineId: appointmentItem.planLineId,
    })
    .from(appointmentItem)
    .innerJoin(treatmentType, eq(treatmentType.id, appointmentItem.treatmentTypeId))
    .where(
      inArray(
        appointmentItem.appointmentId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(appointmentItem.position))
    .all();
  const byAppointment = new Map<string, AppointmentItemView[]>();
  for (const { appointmentId, ...raw } of items) {
    const item = { ...raw, paidCents: Number(raw.paidCents) };
    const list = byAppointment.get(appointmentId) ?? [];
    list.push(item);
    byAppointment.set(appointmentId, list);
  }
  return rows.map((r) => ({ ...r, items: byAppointment.get(r.id) ?? [] }));
}

const viewColumns = {
  id: appointment.id,
  patientId: appointment.patientId,
  firstName: patient.firstName,
  lastName: patient.lastName,
  phoneE164: patient.phoneE164,
  startAt: appointment.startAt,
  endAt: appointment.endAt,
  status: appointment.status,
  notes: appointment.notes,
  reminderOpenedAt: appointment.reminderOpenedAt,
};

/** Appuntamenti che toccano l'intervallo [fromIso, toIso). */
export function listAppointmentsBetween(
  db: DbOrTx,
  fromIso: string,
  toIso: string,
): AppointmentView[] {
  const rows = db
    .select(viewColumns)
    .from(appointment)
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .where(and(lt(appointment.startAt, toIso), gt(appointment.endAt, fromIso)))
    .orderBy(asc(appointment.startAt))
    .all();
  return attachItems(db, rows);
}

export function listPatientAppointments(db: DbOrTx, patientId: string): AppointmentView[] {
  const rows = db
    .select(viewColumns)
    .from(appointment)
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .where(eq(appointment.patientId, patientId))
    .orderBy(desc(appointment.startAt))
    .all();
  return attachItems(db, rows);
}

export function getAppointmentView(db: DbOrTx, id: string): AppointmentView | undefined {
  const rows = db
    .select(viewColumns)
    .from(appointment)
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .where(eq(appointment.id, id))
    .all();
  return attachItems(db, rows)[0];
}

/** Prossimo appuntamento programmato da adesso (Home, RF-HOM-01). */
export function nextAppointment(db: DbOrTx, nowIso: string): AppointmentView | undefined {
  const rows = db
    .select(viewColumns)
    .from(appointment)
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .where(and(eq(appointment.status, 'scheduled'), gt(appointment.startAt, nowIso)))
    .orderBy(asc(appointment.startAt))
    .limit(1)
    .all();
  return attachItems(db, rows)[0];
}

export function getAppointment(db: DbOrTx, id: string): AppointmentRow | undefined {
  return db.select().from(appointment).where(eq(appointment.id, id)).get();
}

export function getAppointmentItems(db: DbOrTx, appointmentId: string): AppointmentItemRow[] {
  return db
    .select()
    .from(appointmentItem)
    .where(eq(appointmentItem.appointmentId, appointmentId))
    .orderBy(asc(appointmentItem.position))
    .all();
}

export function insertAppointment(db: DbOrTx, row: NewAppointmentRow): void {
  db.insert(appointment).values(row).run();
}

export function updateAppointmentRow(
  db: DbOrTx,
  id: string,
  values: Partial<NewAppointmentRow>,
): void {
  db.update(appointment).set(values).where(eq(appointment.id, id)).run();
}

export function insertAppointmentItems(db: DbOrTx, rows: NewAppointmentItemRow[]): void {
  if (rows.length) db.insert(appointmentItem).values(rows).run();
}

export function deleteAppointmentItems(db: DbOrTx, appointmentId: string): void {
  db.delete(appointmentItem).where(eq(appointmentItem.appointmentId, appointmentId)).run();
}

export function deleteAppointmentRow(db: DbOrTx, id: string): void {
  db.delete(appointment).where(eq(appointment.id, id)).run();
}

/** Euro già pagati sulle voci di un appuntamento (RF-CAL-15 CA2). */
export function allocatedOnAppointment(db: DbOrTx, appointmentId: string): number {
  const row = db
    .select({ total: sql<number>`coalesce(sum(${paymentAllocation.amountCents}), 0)` })
    .from(paymentAllocation)
    .innerJoin(appointmentItem, eq(appointmentItem.id, paymentAllocation.appointmentItemId))
    .where(eq(appointmentItem.appointmentId, appointmentId))
    .get();
  return Number(row?.total ?? 0);
}

/** Ultima prestazione usata per il paziente: si propone nel nuovo appuntamento (RF-CAL-05). */
export function lastTreatmentForPatient(db: DbOrTx, patientId: string): string | undefined {
  return db
    .select({ id: appointmentItem.treatmentTypeId })
    .from(appointmentItem)
    .innerJoin(appointment, eq(appointment.id, appointmentItem.appointmentId))
    .where(eq(appointment.patientId, patientId))
    .orderBy(desc(appointment.startAt), asc(appointmentItem.position))
    .limit(1)
    .get()?.id;
}

export function countAppointmentsBetween(db: DbOrTx, fromIso: string, toIso: string): number {
  return (
    db
      .select({ n: count() })
      .from(appointment)
      .where(and(lt(appointment.startAt, toIso), gt(appointment.endAt, fromIso)))
      .get()?.n ?? 0
  );
}

export function updateAppointmentItemRow(
  db: DbOrTx,
  id: string,
  values: Partial<NewAppointmentItemRow>,
): void {
  db.update(appointmentItem).set(values).where(eq(appointmentItem.id, id)).run();
}

export function deleteAppointmentItemRow(db: DbOrTx, id: string): void {
  db.delete(appointmentItem).where(eq(appointmentItem.id, id)).run();
}
