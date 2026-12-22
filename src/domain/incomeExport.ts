/**
 * Contenuto dell'esportazione degli incassi (RF-REP-06). Criterio di cassa: un pagamento conta nel
 * giorno in cui è stato ricevuto. Ogni pagamento si divide sulle prestazioni che copre, con data e
 * ora della seduta; la parte non ripartita è un anticipo. Totali accorpati per paziente, per periodo
 * e per metodo. Niente cartella clinica né nomi dei percorsi (CA7).
 */
import { compareItalian } from './collation';
import { sum, type Cents } from './money';
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, type PaymentMethod } from './payments';
import { periodBuckets, signedAmount, type ReportPayment } from './reports';
import {
  addDays,
  formatItalianDate,
  instantToLocalDate,
  instantToLocalTime,
  type LocalDate,
  type LocalTime,
  type Period,
} from './time';

/** Una prestazione coperta (in tutto o in parte) da un pagamento. */
export interface ExportAllocation {
  itemId: string;
  /** Istante di inizio della seduta (ISO UTC). */
  startAt: string;
  treatmentName: string;
  amountCents: Cents;
}

export interface ExportPayment extends ReportPayment {
  allocations: readonly ExportAllocation[];
}

/** Una riga del dettaglio: la quota di un pagamento su una prestazione, o la parte senza prestazione. */
export interface ExportLine {
  paymentId: string;
  patientId: string;
  patient: string;
  paidOn: LocalDate;
  method: PaymentMethod;
  methodLabel: string;
  /** Data e ora locali della prestazione; `null` per un anticipo non ripartito o un rimborso. */
  serviceOn: LocalDate | null;
  serviceTime: LocalTime | null;
  service: string;
  /** Con segno: i rimborsi sono negativi. */
  amountCents: Cents;
}

export interface PatientSummary {
  patientId: string;
  patient: string;
  payments: number;
  services: number;
  totalCents: Cents;
  /** Quota sul totale del periodo (0–1); 0 se il totale non è positivo. */
  share: number;
  /** Righe del paziente in ordine di prestazione. */
  lines: ExportLine[];
}

export interface BucketSummary {
  label: string;
  payments: number;
  totalCents: Cents;
}

export interface MethodSummary {
  method: PaymentMethod;
  label: string;
  payments: number;
  totalCents: Cents;
  share: number;
}

export interface IncomeExport {
  title: string;
  /** Etichetta del periodo, es. "novembre 2026", "T4 2026", "2026". */
  periodLabel: string;
  patientLabel: string;
  /** Per la tabella del periodo: "settimana" per un mese, "mese" per trimestre e anno. */
  bucketKind: 'week' | 'month';
  payments: number;
  /** Prestazioni distinte coperte dai pagamenti del periodo. */
  services: number;
  patients: number;
  totalCents: Cents;
  /** Dettaglio in ordine di incasso, poi paziente e prestazione. */
  lines: ExportLine[];
  /** Pazienti accorpati, dal totale più alto. */
  byPatient: PatientSummary[];
  buckets: BucketSummary[];
  byMethod: MethodSummary[];
  fileBase: string;
}

export const ADVANCE_LABEL = 'Anticipo (non ancora su una seduta)';
export const REFUND_LABEL = 'Rimborso';

const MONTH_NAMES = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

export function exportPeriodLabel(period: Period): string {
  if (period.kind === 'quarter') return period.label.split(' · ')[0]!;
  return period.label;
}

/** Parte del nome del file: `novembre-2026`, `t4-2026`, `2026`. */
function periodSlug(period: Period): string {
  const year = period.startOn.slice(0, 4);
  if (period.kind === 'month')
    return `${MONTH_NAMES[Number(period.startOn.slice(5, 7)) - 1]}-${year}`;
  if (period.kind === 'quarter') return `t${period.key.slice(-1)}-${year}`;
  if (period.kind === 'week') return period.key.toLowerCase();
  return year;
}

/** Solo lettere e cifre ASCII: il nome del file passa per app ed email diverse. */
export function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function patientName(p: { firstName: string; lastName: string }): string {
  return `${p.lastName} ${p.firstName}`.trim();
}

const byName = compareItalian;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** Data e ora della prestazione per ordinare; l'anticipo va dopo le prestazioni, in data di incasso. */
const serviceKey = (l: ExportLine) => `${l.serviceOn ?? l.paidOn}T${l.serviceTime ?? '99:99'}`;

/** Righe di un pagamento: una per prestazione coperta, più l'eventuale parte non ripartita. */
function linesOf(p: ExportPayment): ExportLine[] {
  const base = {
    paymentId: p.id,
    patientId: p.patientId,
    patient: patientName(p),
    paidOn: p.paidOn,
    method: p.method,
    methodLabel: PAYMENT_METHOD_LABEL[p.method],
  };
  if (p.kind === 'refund')
    return [
      {
        ...base,
        serviceOn: null,
        serviceTime: null,
        service: REFUND_LABEL,
        amountCents: signedAmount(p),
      },
    ];
  const out: ExportLine[] = [...p.allocations]
    .sort((a, b) => cmp(a.startAt, b.startAt))
    .map((a) => ({
      ...base,
      serviceOn: instantToLocalDate(a.startAt),
      serviceTime: instantToLocalTime(a.startAt),
      service: a.treatmentName,
      amountCents: a.amountCents,
    }));
  const rest = p.amountCents - sum(p.allocations.map((a) => a.amountCents));
  if (rest !== 0 || out.length === 0)
    out.push({
      ...base,
      serviceOn: null,
      serviceTime: null,
      service: ADVANCE_LABEL,
      amountCents: rest,
    });
  return out;
}

const shareOf = (part: Cents, total: Cents) => (total > 0 ? part / total : 0);

export function buildIncomeExport(
  period: Period,
  payments: readonly ExportPayment[],
  patient: { firstName: string; lastName: string } | null,
): IncomeExport {
  const inPeriod = payments.filter((p) => p.paidOn >= period.startOn && p.paidOn < period.endOn);
  const totalCents = sum(inPeriod.map(signedAmount));
  const lines = inPeriod
    .flatMap(linesOf)
    .sort(
      (a, b) =>
        cmp(a.paidOn, b.paidOn) ||
        byName(a.patient, b.patient) ||
        cmp(a.paymentId, b.paymentId) ||
        cmp(serviceKey(a), serviceKey(b)),
    );

  const patients = new Map<string, PatientSummary>();
  const items = new Map<string, Set<string>>();
  for (const p of inPeriod) {
    let row = patients.get(p.patientId);
    if (!row) {
      row = {
        patientId: p.patientId,
        patient: patientName(p),
        payments: 0,
        services: 0,
        totalCents: 0,
        share: 0,
        lines: [],
      };
      patients.set(p.patientId, row);
      items.set(p.patientId, new Set());
    }
    row.payments += 1;
    row.totalCents += signedAmount(p);
    for (const a of p.allocations) items.get(p.patientId)!.add(a.itemId);
  }
  for (const l of lines) patients.get(l.patientId)!.lines.push(l);
  const byPatient = [...patients.values()]
    .map((r) => ({
      ...r,
      services: items.get(r.patientId)!.size,
      share: shareOf(r.totalCents, totalCents),
      lines: [...r.lines].sort((a, b) => cmp(serviceKey(a), serviceKey(b))),
    }))
    .sort((a, b) => b.totalCents - a.totalCents || byName(a.patient, b.patient));

  const bucketPeriod = period.kind === 'week' ? null : period;
  const buckets: BucketSummary[] = (bucketPeriod ? periodBuckets(bucketPeriod) : []).map((b) => {
    const mine = inPeriod.filter((p) => p.paidOn >= b.startOn && p.paidOn < b.endOn);
    const label =
      period.kind === 'month'
        ? `${formatItalianDate(b.startOn).slice(0, 5)}–${formatItalianDate(addDays(b.endOn, -1)).slice(0, 5)}`
        : `${MONTH_NAMES[Number(b.startOn.slice(5, 7)) - 1]!} ${b.startOn.slice(0, 4)}`;
    return { label, payments: mine.length, totalCents: sum(mine.map(signedAmount)) };
  });

  const byMethod = PAYMENT_METHODS.map((method) => {
    const mine = inPeriod.filter((p) => p.method === method);
    const cents = sum(mine.map(signedAmount));
    return {
      method,
      label: PAYMENT_METHOD_LABEL[method],
      payments: mine.length,
      totalCents: cents,
      share: shareOf(cents, totalCents),
    };
  });

  const periodLabel = exportPeriodLabel(period);
  return {
    title: `Incassi ${periodLabel}`,
    periodLabel,
    patientLabel: patient ? patientName(patient) : 'Tutti i pazienti',
    bucketKind: period.kind === 'month' ? 'week' : 'month',
    payments: inPeriod.length,
    services: [...items.values()].reduce((n, s) => n + s.size, 0),
    patients: byPatient.length,
    totalCents,
    lines,
    byPatient,
    buckets,
    byMethod,
    fileBase: `incassi_${periodSlug(period)}${patient ? `_${slug(patientName(patient))}` : ''}`,
  };
}

/** Importo per CSV: `1234,50`, senza separatore delle migliaia. */
const csvAmount = (cents: Cents) =>
  `${cents < 0 ? '-' : ''}${Math.floor(Math.abs(cents) / 100)},${String(Math.abs(cents) % 100).padStart(2, '0')}`;

const csvCell = (text: string) =>
  /[;"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;

export const DETAIL_COLUMNS = [
  'Data incasso',
  'Paziente',
  'Prestazione',
  'Data prestazione',
  'Ora',
  'Metodo',
  'Importo (€)',
] as const;

/** CSV per Excel in italiano: UTF-8 con BOM, `;` e virgola decimale (CA4). Una riga per quota. */
export function incomeCsv(data: IncomeExport): string {
  const lines = [DETAIL_COLUMNS.join(';')];
  for (const l of data.lines)
    lines.push(
      [
        formatItalianDate(l.paidOn),
        csvCell(l.patient),
        csvCell(l.service),
        l.serviceOn ? formatItalianDate(l.serviceOn) : '',
        l.serviceTime ?? '',
        l.methodLabel,
        csvAmount(l.amountCents),
      ].join(';'),
    );
  lines.push(`Totale ${data.periodLabel};;;;;;${csvAmount(data.totalCents)}`);
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
