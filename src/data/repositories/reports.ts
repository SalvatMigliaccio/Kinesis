/** Letture per i resoconti degli incassi (RF-REP): pagamenti per data di incasso e visite svolte. */
import { and, asc, eq, gte, lt, type SQL } from 'drizzle-orm';

import { appointment, patient, payment } from '../schema';
import type { DbOrTx } from '../types';

/** Pagamenti e rimborsi con data di incasso nell'intervallo `[fromOn, toOn)`. */
export function paymentsBetween(db: DbOrTx, fromOn: string, toOn: string, patientId?: string) {
  const where: SQL[] = [gte(payment.paidOn, fromOn), lt(payment.paidOn, toOn)];
  if (patientId) where.push(eq(payment.patientId, patientId));
  return db
    .select({
      id: payment.id,
      patientId: payment.patientId,
      firstName: patient.firstName,
      lastName: patient.lastName,
      paidOn: payment.paidOn,
      amountCents: payment.amountCents,
      method: payment.method,
      kind: payment.kind,
    })
    .from(payment)
    .innerJoin(patient, eq(patient.id, payment.patientId))
    .where(and(...where))
    .orderBy(asc(payment.paidOn), asc(payment.createdAt))
    .all();
}

/** Appuntamenti svolti con inizio nell'intervallo di istanti `[fromAt, toAt)`. */
export function doneVisitsBetween(db: DbOrTx, fromAt: string, toAt: string, patientId?: string) {
  const where: SQL[] = [
    eq(appointment.status, 'done'),
    gte(appointment.startAt, fromAt),
    lt(appointment.startAt, toAt),
  ];
  if (patientId) where.push(eq(appointment.patientId, patientId));
  return db
    .select({
      patientId: appointment.patientId,
      firstName: patient.firstName,
      lastName: patient.lastName,
      startAt: appointment.startAt,
    })
    .from(appointment)
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .where(and(...where))
    .all();
}
