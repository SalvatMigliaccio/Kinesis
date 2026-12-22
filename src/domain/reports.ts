/**
 * Resoconti degli incassi (RF-REP-01, 02, 05, 10, 11). Criterio di cassa: un pagamento conta nel
 * giorno in cui è stato ricevuto, anche se copre sedute di un altro periodo (RF-PAG-05 CA6). Le
 * visite sono gli appuntamenti svolti, uno per appuntamento anche con più prestazioni.
 */
import { compareItalian } from './collation';
import { sum, type Cents } from './money';
import { PAYMENT_METHODS, type PaymentMethod } from './payments';
import { addDays, isoWeekday, periodContaining, type LocalDate, type Period } from './time';

export interface ReportPayment {
  id: string;
  patientId: string;
  firstName: string;
  lastName: string;
  paidOn: LocalDate;
  amountCents: Cents;
  method: PaymentMethod;
  kind: 'payment' | 'refund';
}

export interface ReportVisit {
  patientId: string;
  firstName: string;
  lastName: string;
  /** Data locale della seduta. */
  date: LocalDate;
}

export interface ReportBucket {
  key: string;
  label: string;
  startOn: LocalDate;
  endOn: LocalDate;
  incomeCents: Cents;
  visits: number;
}

export interface PatientReportRow {
  patientId: string;
  firstName: string;
  lastName: string;
  visits: number;
  incomeCents: Cents;
  toCollectCents: Cents;
  /** `null` senza visite nel periodo. */
  averagePerVisitCents: Cents | null;
}

export interface PeriodReport {
  incomeCents: Cents;
  payments: number;
  visits: number;
  patientsSeen: number;
  toCollectCents: Cents;
  byMethod: { method: PaymentMethod; cents: Cents; share: number }[];
  buckets: ReportBucket[];
  patients: PatientReportRow[];
  /** Incassato diviso i pazienti che hanno pagato; `null` se nessuno. */
  averagePerPatientCents: Cents | null;
  /** Per trimestre e anno: incassato diviso i mesi già iniziati. */
  averagePerMonthCents: Cents | null;
}

/** Un rimborso conta in negativo. */
export const signedAmount = (p: Pick<ReportPayment, 'amountCents' | 'kind'>): Cents =>
  p.kind === 'refund' ? -p.amountCents : p.amountCents;

const WEEKDAYS = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const MONTHS_SHORT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
];

/** Suddivisione per il grafico: giorni della settimana, settimane del mese, mesi altrimenti. */
export function periodBuckets(period: Period): Omit<ReportBucket, 'incomeCents' | 'visits'>[] {
  const out: Omit<ReportBucket, 'incomeCents' | 'visits'>[] = [];
  if (period.kind === 'week') {
    for (let i = 0; i < 7; i++) {
      const day = addDays(period.startOn, i);
      out.push({
        key: day,
        label: `${WEEKDAYS[i]} ${Number(day.slice(8))}`,
        startOn: day,
        endOn: addDays(day, 1),
      });
    }
    return out;
  }
  if (period.kind === 'month') {
    // Settimane da lunedì, tagliate ai confini del mese.
    let start = period.startOn;
    while (start < period.endOn) {
      const nextMonday = addDays(start, 8 - isoWeekday(start));
      const end = nextMonday < period.endOn ? nextMonday : period.endOn;
      const last = addDays(end, -1);
      out.push({
        key: start,
        label: `${Number(start.slice(8))}–${Number(last.slice(8))}`,
        startOn: start,
        endOn: end,
      });
      start = end;
    }
    return out;
  }
  let month = periodContaining('month', period.startOn);
  while (month.startOn < period.endOn) {
    out.push({
      key: month.key,
      label: MONTHS_SHORT[Number(month.startOn.slice(5, 7)) - 1]!,
      startOn: month.startOn,
      endOn: month.endOn,
    });
    month = periodContaining('month', month.endOn);
  }
  return out;
}

const inRange = (date: LocalDate, b: { startOn: LocalDate; endOn: LocalDate }) =>
  date >= b.startOn && date < b.endOn;

export function buildReport(input: {
  period: Period;
  today: LocalDate;
  payments: readonly ReportPayment[];
  visits: readonly ReportVisit[];
  toCollect: { totalCents: Cents; byPatient: ReadonlyMap<string, Cents> };
  /** Pazienti con da incassare ma senza visite né pagamenti: compaiono comunque in tabella. */
  names?: ReadonlyMap<string, { firstName: string; lastName: string }>;
}): PeriodReport {
  const { period, today } = input;
  const payments = input.payments.filter((p) => inRange(p.paidOn, period));
  const visits = input.visits.filter((v) => inRange(v.date, period));
  const incomeCents = sum(payments.map(signedAmount));

  const byMethod = PAYMENT_METHODS.map((method) => {
    const cents = sum(payments.filter((p) => p.method === method).map(signedAmount));
    return { method, cents, share: incomeCents > 0 ? cents / incomeCents : 0 };
  });

  const buckets = periodBuckets(period).map((b) => ({
    ...b,
    incomeCents: sum(payments.filter((p) => inRange(p.paidOn, b)).map(signedAmount)),
    visits: visits.filter((v) => inRange(v.date, b)).length,
  }));

  const rows = new Map<string, PatientReportRow>();
  const row = (id: string, firstName: string, lastName: string) => {
    let r = rows.get(id);
    if (!r) {
      r = {
        patientId: id,
        firstName,
        lastName,
        visits: 0,
        incomeCents: 0,
        toCollectCents: input.toCollect.byPatient.get(id) ?? 0,
        averagePerVisitCents: null,
      };
      rows.set(id, r);
    }
    return r;
  };
  for (const p of payments)
    row(p.patientId, p.firstName, p.lastName).incomeCents += signedAmount(p);
  for (const v of visits) row(v.patientId, v.firstName, v.lastName).visits += 1;
  for (const [id, cents] of input.toCollect.byPatient) {
    const name = input.names?.get(id);
    if (cents > 0 && name) row(id, name.firstName, name.lastName);
  }
  const patients = [...rows.values()]
    .map((r) => ({
      ...r,
      averagePerVisitCents: r.visits > 0 ? Math.round(r.incomeCents / r.visits) : null,
    }))
    .sort(
      (a, b) =>
        b.incomeCents - a.incomeCents ||
        b.visits - a.visits ||
        compareItalian(a.lastName, b.lastName),
    );

  const paying = patients.filter((p) => p.incomeCents > 0).length;
  const startedMonths =
    period.kind === 'quarter' || period.kind === 'year'
      ? buckets.filter((b) => b.startOn <= today).length
      : 0;
  return {
    incomeCents,
    payments: payments.length,
    visits: visits.length,
    patientsSeen: new Set(visits.map((v) => v.patientId)).size,
    toCollectCents: input.toCollect.totalCents,
    byMethod,
    buckets,
    patients,
    averagePerPatientCents: paying ? Math.round(incomeCents / paying) : null,
    averagePerMonthCents: startedMonths ? Math.round(incomeCents / startedMonths) : null,
  };
}

export type PatientSort = 'income' | 'visits' | 'toCollect' | 'name';

export function sortPatientRows(
  rows: readonly PatientReportRow[],
  by: PatientSort,
): PatientReportRow[] {
  const byName = (a: PatientReportRow, b: PatientReportRow) =>
    compareItalian(a.lastName, b.lastName) || compareItalian(a.firstName, b.firstName);
  return [...rows].sort((a, b) => {
    if (by === 'name') return byName(a, b);
    const key = by === 'income' ? 'incomeCents' : by === 'visits' ? 'visits' : 'toCollectCents';
    return b[key] - a[key] || byName(a, b);
  });
}
