/**
 * Contenuto dell'esportazione degli incassi (RF-REP-06): una riga per pagamento con paziente e
 * importo, subtotali per mese su trimestre e anno, totale. Uguale in Excel, CSV e PDF. Niente
 * cartella clinica né nomi dei percorsi (CA7).
 */
import { sum, type Cents } from './money';
import { signedAmount, type ReportPayment } from './reports';
import { periodContaining, type Period } from './time';

export type ExportRow =
  | { type: 'payment'; patient: string; amountCents: Cents }
  | { type: 'subtotal'; label: string; amountCents: Cents }
  | { type: 'total'; label: string; amountCents: Cents };

export interface IncomeExport {
  title: string;
  /** Etichetta del periodo, es. "novembre 2026", "T4 2026", "2026". */
  periodLabel: string;
  patientLabel: string;
  rows: ExportRow[];
  payments: number;
  totalCents: Cents;
  fileBase: string;
}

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

export function buildIncomeExport(
  period: Period,
  payments: readonly ReportPayment[],
  patient: { firstName: string; lastName: string } | null,
): IncomeExport {
  const sorted = [...payments]
    .filter((p) => p.paidOn >= period.startOn && p.paidOn < period.endOn)
    .sort((a, b) =>
      a.paidOn === b.paidOn
        ? patientName(a).localeCompare(patientName(b), 'it')
        : a.paidOn < b.paidOn
          ? -1
          : 1,
    );
  const rows: ExportRow[] = [];
  const withSubtotals = period.kind === 'quarter' || period.kind === 'year';
  let month = '';
  let monthRows: Cents[] = [];
  const closeMonth = () => {
    if (withSubtotals && month)
      rows.push({
        type: 'subtotal',
        label: `Totale ${periodContaining('month', `${month}-01`).label}`,
        amountCents: sum(monthRows),
      });
  };
  for (const p of sorted) {
    const m = p.paidOn.slice(0, 7);
    if (m !== month) {
      closeMonth();
      month = m;
      monthRows = [];
    }
    const amountCents = signedAmount(p);
    monthRows.push(amountCents);
    rows.push({ type: 'payment', patient: patientName(p), amountCents });
  }
  closeMonth();
  const totalCents = sum(sorted.map(signedAmount));
  const periodLabel = exportPeriodLabel(period);
  rows.push({ type: 'total', label: `Totale ${periodLabel}`, amountCents: totalCents });
  return {
    title: `Incassi ${periodLabel}`,
    periodLabel,
    patientLabel: patient ? patientName(patient) : 'Tutti i pazienti',
    rows,
    payments: sorted.length,
    totalCents,
    fileBase: `incassi_${periodSlug(period)}${patient ? `_${slug(patientName(patient))}` : ''}`,
  };
}

/** Importo per CSV e PDF: `1234,50` (CSV, senza separatore delle migliaia) . */
const csvAmount = (cents: Cents) =>
  `${cents < 0 ? '-' : ''}${Math.floor(Math.abs(cents) / 100)},${String(Math.abs(cents) % 100).padStart(2, '0')}`;

const csvCell = (text: string) =>
  /[;"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;

/** CSV per Excel in italiano: UTF-8 con BOM, `;` e virgola decimale (CA4). */
export function incomeCsv(data: IncomeExport): string {
  const lines = ['Paziente;Importo (€)'];
  for (const r of data.rows)
    lines.push(
      `${csvCell(r.type === 'payment' ? r.patient : r.label)};${csvAmount(r.amountCents)}`,
    );
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
