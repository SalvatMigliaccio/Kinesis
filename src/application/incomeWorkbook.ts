/**
 * File Excel e PDF dell'esportazione degli incassi (RF-REP-06). Excel: foglio «Riepilogo» con
 * indicatori, tabelle accorpate (per paziente, per periodo, per metodo) e grafici; foglio «Incassi»
 * con una riga per prestazione pagata (data e ora della seduta, data di incasso, metodo), filtrabile;
 * foglio «Per paziente» con le righe di ogni paziente raggruppate sotto il suo totale.
 */
import type { IncomeExport } from '../domain/incomeExport';
import { formatEuro } from '../domain/money';
import { formatItalianDate } from '../domain/time';
import type { PdfRow } from '../infra/export/pdf';
import {
  buildWorkbook,
  type Cell,
  type CellStyle,
  type ChartSpec,
  type SheetRow,
  type SheetSpec,
} from '../infra/export/xlsx';

const text = (value: string, style: CellStyle = 'normal'): Cell => ({ kind: 'text', value, style });
const money = (cents: number, style: CellStyle = 'normal', formula?: string): Cell =>
  formula
    ? { kind: 'money', value: cents, style, formula }
    : { kind: 'money', value: cents, style };
const int = (value: number, style: CellStyle = 'normal'): Cell => ({ kind: 'int', value, style });
const pct = (value: number, style: CellStyle = 'normal'): Cell => ({
  kind: 'percent',
  value,
  style,
});
const date = (value: string): Cell => ({ kind: 'date', value });
const time = (value: string): Cell => ({ kind: 'time', value });
const row = (...cells: (Cell | null)[]): SheetRow => ({ cells });
const blank: SheetRow = { cells: [] };
/** Una riga di intestazione di sezione con la linea sotto su `width` colonne. */
const section = (title: string, width: number): SheetRow =>
  row(text(title, 'section'), ...Array.from({ length: width - 1 }, () => text('', 'section')));
const euros = (cents: number) => cents / 100;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface WorkbookHeading {
  /** Nome dello studio o della professionista. */
  owner: string;
  createdOn: string;
}

function summarySheet(data: IncomeExport, heading: WorkbookHeading): SheetSpec {
  const rows: SheetRow[] = [
    { cells: [text(data.title, 'title')], height: 30 },
    row(
      text(
        `${heading.owner} · ${data.patientLabel} · creato il ${formatItalianDate(heading.createdOn)}`,
        'subtitle',
      ),
    ),
    blank,
    row(
      text('Totale incassato', 'kpiLabel'),
      text('Pagamenti', 'kpiLabel'),
      text('Pazienti', 'kpiLabel'),
      text('Prestazioni', 'kpiLabel'),
    ),
    {
      cells: [
        money(data.totalCents, 'kpiValue'),
        int(data.payments, 'kpiValue'),
        int(data.patients, 'kpiValue'),
        int(data.services, 'kpiValue'),
      ],
      height: 26,
    },
    blank,
  ];
  const charts: ChartSpec[] = [];
  const r = () => rows.length + 1; // numero (da 1) della prossima riga

  // Per paziente.
  rows.push(section('Incassi per paziente', 5));
  rows.push(
    row(
      text('Paziente', 'header'),
      text('Pagamenti', 'header'),
      text('Prestazioni', 'header'),
      text('Incassato', 'header'),
      text('% sul totale', 'header'),
    ),
  );
  const pFirst = r();
  for (const p of data.byPatient)
    rows.push(
      row(text(p.patient), int(p.payments), int(p.services), money(p.totalCents), pct(p.share)),
    );
  const pLast = r() - 1;
  rows.push(
    row(
      text('Totale', 'total'),
      int(data.payments, 'total'),
      int(data.services, 'total'),
      money(data.totalCents, 'total', pLast >= pFirst ? `SUM(D${pFirst}:D${pLast})` : undefined),
      pct(data.totalCents > 0 ? 1 : 0, 'total'),
    ),
  );
  if (data.byPatient.length > 1)
    charts.push({
      type: 'bar',
      title: 'Incassato per paziente',
      seriesName: 'Incassato',
      categoriesRef: `A${pFirst}:A${pLast}`,
      valuesRef: `D${pFirst}:D${pLast}`,
      categories: data.byPatient.map((p) => p.patient),
      values: data.byPatient.map((p) => euros(p.totalCents)),
      from: [0, 0],
      to: [0, Math.max(14, Math.ceil(data.byPatient.length * 1.6) + 5)],
    });
  rows.push(blank);

  // Per settimana o mese.
  if (data.buckets.length > 0) {
    const unit = data.bucketKind === 'week' ? 'settimana' : 'mese';
    rows.push(section(`Incassi per ${unit}`, 5));
    rows.push(
      row(
        text(data.bucketKind === 'week' ? 'Settimana' : 'Mese', 'header'),
        text('Pagamenti', 'header'),
        text('', 'header'),
        text('Incassato', 'header'),
        text('', 'header'),
      ),
    );
    const bFirst = r();
    for (const b of data.buckets)
      rows.push(row(text(b.label), int(b.payments), null, money(b.totalCents)));
    const bLast = r() - 1;
    rows.push(
      row(
        text('Totale', 'total'),
        int(data.payments, 'total'),
        text('', 'total'),
        money(data.totalCents, 'total', `SUM(D${bFirst}:D${bLast})`),
        text('', 'total'),
      ),
    );
    charts.push({
      type: 'column',
      title: `Incassato per ${unit}`,
      seriesName: 'Incassato',
      categoriesRef: `A${bFirst}:A${bLast}`,
      valuesRef: `D${bFirst}:D${bLast}`,
      categories: data.buckets.map((b) => b.label),
      values: data.buckets.map((b) => euros(b.totalCents)),
      from: [0, 0],
      to: [0, 16],
    });
    rows.push(blank);
  }

  // Per metodo: solo i metodi usati nel periodo.
  const methods = data.byMethod.filter((m) => m.payments > 0);
  rows.push(section('Metodo di pagamento', 5));
  rows.push(
    row(
      text('Metodo', 'header'),
      text('Pagamenti', 'header'),
      text('', 'header'),
      text('Incassato', 'header'),
      text('% sul totale', 'header'),
    ),
  );
  const mFirst = r();
  for (const m of methods)
    rows.push(row(text(m.label), int(m.payments), null, money(m.totalCents), pct(m.share)));
  const mLast = r() - 1;
  rows.push(
    row(
      text('Totale', 'total'),
      int(data.payments, 'total'),
      text('', 'total'),
      money(data.totalCents, 'total', mLast >= mFirst ? `SUM(D${mFirst}:D${mLast})` : undefined),
      pct(data.totalCents > 0 ? 1 : 0, 'total'),
    ),
  );
  if (methods.length > 0 && methods.every((m) => m.totalCents >= 0))
    charts.push({
      type: 'pie',
      title: 'Incassato per metodo',
      seriesName: 'Incassato',
      categoriesRef: `A${mFirst}:A${mLast}`,
      valuesRef: `D${mFirst}:D${mLast}`,
      categories: methods.map((m) => m.label),
      values: methods.map((m) => euros(m.totalCents)),
      from: [0, 0],
      to: [0, 15],
    });
  rows.push(blank);
  rows.push(
    row(text('Criterio di cassa: ogni incasso conta nel giorno in cui è stato ricevuto.', 'muted')),
    row(text('Il dettaglio con date e ore è nei fogli «Incassi» e «Per paziente».', 'muted')),
  );

  // Grafici impilati a destra delle tabelle (colonne G–P).
  let top = 3;
  const placed = charts.map((c) => {
    const height = c.to[1];
    const out: ChartSpec = { ...c, from: [6, top], to: [16, top + height] };
    top += height + 1;
    return out;
  });
  return {
    name: 'Riepilogo',
    widths: [34, 12, 13, 16, 13, 3],
    rows,
    charts: data.payments > 0 ? placed : [],
    landscape: true,
    onePage: true,
  };
}

function detailSheet(data: IncomeExport): SheetSpec {
  const header = row(
    text('Data incasso', 'header'),
    text('Paziente', 'header'),
    text('Prestazione', 'header'),
    text('Data prestazione', 'header'),
    text('Ora', 'header'),
    text('Metodo', 'header'),
    text('Importo', 'header'),
  );
  const rows: SheetRow[] = [header];
  for (const l of data.lines)
    rows.push(
      row(
        date(l.paidOn),
        text(l.patient),
        text(l.service),
        l.serviceOn ? date(l.serviceOn) : null,
        l.serviceTime ? time(l.serviceTime) : null,
        text(l.methodLabel),
        money(l.amountCents),
      ),
    );
  const last = rows.length;
  rows.push(blank);
  rows.push(
    row(
      text(last > 1 ? 'Totale (righe visibili con il filtro)' : 'Totale', 'total'),
      ...Array.from({ length: 5 }, () => text('', 'total')),
      money(data.totalCents, 'total', last > 1 ? `SUBTOTAL(109,G2:G${last})` : undefined),
    ),
  );
  return {
    name: 'Incassi',
    widths: [14, 28, 36, 17, 8, 14, 14],
    rows,
    freezeRows: 1,
    ...(last > 1 ? { autoFilter: `A1:G${last}` } : {}),
    landscape: true,
  };
}

function byPatientSheet(data: IncomeExport): SheetSpec {
  const rows: SheetRow[] = [
    row(
      text('Paziente / prestazione', 'header'),
      text('Data prestazione', 'header'),
      text('Ora', 'header'),
      text('Data incasso', 'header'),
      text('Metodo', 'header'),
      text('Importo', 'header'),
    ),
  ];
  for (const p of data.byPatient) {
    rows.push(
      row(
        text(p.patient, 'group'),
        text(
          `${plural(p.payments, 'pagamento', 'pagamenti')} · ${plural(p.services, 'prestazione', 'prestazioni')}`,
          'group',
        ),
        text('', 'group'),
        text('', 'group'),
        text('', 'group'),
        text('', 'group'),
      ),
    );
    const first = rows.length + 1;
    for (const l of p.lines)
      rows.push({
        cells: [
          text(l.service),
          l.serviceOn ? date(l.serviceOn) : null,
          l.serviceTime ? time(l.serviceTime) : null,
          date(l.paidOn),
          text(l.methodLabel),
          money(l.amountCents),
        ],
        outline: 1,
      });
    const last = rows.length;
    rows.push(
      row(
        text(`Totale ${p.patient}`, 'subtotal'),
        ...Array.from({ length: 4 }, () => text('', 'subtotal')),
        money(p.totalCents, 'subtotal', `SUBTOTAL(9,F${first}:F${last})`),
      ),
    );
    rows.push(blank);
  }
  const end = rows.length;
  rows.push(
    row(
      text(`Totale ${data.periodLabel}`, 'total'),
      ...Array.from({ length: 4 }, () => text('', 'total')),
      // SUBTOTAL ignora i subtotali dei pazienti: somma ogni riga una volta sola.
      money(data.totalCents, 'total', end > 1 ? `SUBTOTAL(9,F2:F${end})` : undefined),
    ),
  );
  return {
    name: 'Per paziente',
    widths: [38, 17, 8, 14, 14, 14],
    rows,
    freezeRows: 1,
    landscape: true,
  };
}

export function incomeWorkbook(data: IncomeExport, heading: WorkbookHeading): Uint8Array {
  return buildWorkbook([summarySheet(data, heading), detailSheet(data), byPatientSheet(data)]);
}

/** Righe del PDF: riepilogo per paziente, poi il dettaglio di ognuno con data e ora. */
export function incomePdfRows(data: IncomeExport): PdfRow[] {
  const out: PdfRow[] = [{ text: 'Riepilogo per paziente', amount: '', bold: true }];
  for (const p of data.byPatient)
    out.push({
      text: `${p.patient} · ${plural(p.payments, 'pagamento', 'pagamenti')}, ${plural(p.services, 'prestazione', 'prestazioni')}`,
      amount: formatEuro(p.totalCents),
    });
  out.push({
    text: `Totale ${data.periodLabel}`,
    amount: formatEuro(data.totalCents),
    bold: true,
    rule: true,
  });
  if (data.byPatient.length === 0) return out;
  out.push({ text: '', amount: '' });
  out.push({ text: 'Dettaglio', amount: '', bold: true });
  for (const p of data.byPatient) {
    out.push({ text: p.patient, amount: '', bold: true });
    for (const l of p.lines) {
      const when = l.serviceOn ? `${formatItalianDate(l.serviceOn)} ${l.serviceTime ?? ''} · ` : '';
      out.push({
        text: `    ${when}${l.service} · pagato ${formatItalianDate(l.paidOn)} · ${l.methodLabel}`,
        amount: formatEuro(l.amountCents),
      });
    }
    out.push({
      text: `Totale ${p.patient}`,
      amount: formatEuro(p.totalCents),
      bold: true,
      rule: true,
    });
  }
  return out;
}
