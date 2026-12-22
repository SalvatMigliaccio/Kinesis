import { buildIncomeExport, incomeCsv, slug } from './incomeExport';
import { buildReport, periodBuckets, sortPatientRows, type ReportPayment } from './reports';
import { periodContaining } from './time';

const pay = (
  paidOn: string,
  amountCents: number,
  patient: [string, string, string],
  method: ReportPayment['method'] = 'cash',
  kind: ReportPayment['kind'] = 'payment',
): ReportPayment => ({
  id: `${paidOn}-${amountCents}`,
  patientId: patient[0],
  firstName: patient[1],
  lastName: patient[2],
  paidOn,
  amountCents,
  method,
  kind,
});
const ROSSI: [string, string, string] = ['p1', 'Mario', 'Rossi'];
const BIANCHI: [string, string, string] = ['p2', 'Laura', 'Bianchi'];

describe('resoconti', () => {
  it('divide il mese in settimane da lunedì, tagliate ai confini', () => {
    // Febbraio 2027 inizia di lunedì; marzo 2027 inizia di lunedì e finisce di mercoledì.
    expect(periodBuckets(periodContaining('month', '2027-03-10')).map((b) => b.label)).toEqual([
      '1–7',
      '8–14',
      '15–21',
      '22–28',
      '29–31',
    ]);
    expect(periodBuckets(periodContaining('quarter', '2027-05-01')).map((b) => b.label)).toEqual([
      'apr',
      'mag',
      'giu',
    ]);
    expect(periodBuckets(periodContaining('week', '2027-03-31'))[0]!.label).toBe('lun 29');
    expect(periodBuckets(periodContaining('year', '2027-05-01'))).toHaveLength(12);
  });

  it('totali, metodi, medie e tabella per paziente (dataset calcolato a mano)', () => {
    const period = periodContaining('quarter', '2027-02-01');
    const r = buildReport({
      period,
      today: '2027-02-15',
      payments: [
        pay('2027-01-10', 6000, ROSSI, 'cash'),
        pay('2027-02-01', 4000, ROSSI, 'card'),
        pay('2027-02-03', 10000, BIANCHI, 'bank_transfer'),
        pay('2027-02-04', 1000, BIANCHI, 'cash', 'refund'),
        // Fuori dal trimestre: non conta.
        pay('2027-04-01', 9999, ROSSI),
      ],
      visits: [
        { patientId: 'p1', firstName: 'Mario', lastName: 'Rossi', date: '2027-01-10' },
        { patientId: 'p1', firstName: 'Mario', lastName: 'Rossi', date: '2027-02-01' },
        { patientId: 'p2', firstName: 'Laura', lastName: 'Bianchi', date: '2027-03-01' },
      ],
      toCollect: { totalCents: 7000, byPatient: new Map([['p3', 7000]]) },
      names: new Map([['p3', { firstName: 'Sara', lastName: 'Verdi' }]]),
    });
    expect(r).toMatchObject({
      incomeCents: 19000,
      payments: 4,
      visits: 3,
      patientsSeen: 2,
      toCollectCents: 7000,
      averagePerPatientCents: 9500,
      // Gennaio e febbraio iniziati, marzo no.
      averagePerMonthCents: 9500,
    });
    expect(r.byMethod.map((m) => [m.method, m.cents])).toEqual([
      ['cash', 5000],
      ['card', 4000],
      ['bank_transfer', 10000],
    ]);
    expect(r.buckets.map((b) => [b.label, b.incomeCents, b.visits])).toEqual([
      ['gen', 6000, 1],
      ['feb', 13000, 1],
      ['mar', 0, 1],
    ]);
    expect(
      r.patients.map((p) => [p.lastName, p.visits, p.incomeCents, p.averagePerVisitCents]),
    ).toEqual([
      ['Rossi', 2, 10000, 5000],
      ['Bianchi', 1, 9000, 9000],
      ['Verdi', 0, 0, null],
    ]);
    expect(sortPatientRows(r.patients, 'toCollect')[0]!.lastName).toBe('Verdi');
    expect(sortPatientRows(r.patients, 'name').map((p) => p.lastName)).toEqual([
      'Bianchi',
      'Rossi',
      'Verdi',
    ]);
  });
});

describe('esportazione degli incassi', () => {
  const payments = [
    pay('2026-11-03', 4500, ['p1', 'Mario', 'Rossi']),
    pay('2026-10-20', 6000, ['p2', 'Laura', 'Bianchi']),
    pay('2026-10-20', 4000, ['p3', 'Anna', 'Àlvarez']),
    pay('2026-12-01', 500, ['p1', 'Mario', 'Rossi'], 'cash', 'refund'),
  ];

  it('trimestre: righe per data, subtotali per mese e totale; nome del file', () => {
    const data = buildIncomeExport(periodContaining('quarter', '2026-11-15'), payments, null);
    expect(data.rows).toEqual([
      { type: 'payment', patient: 'Àlvarez Anna', amountCents: 4000 },
      { type: 'payment', patient: 'Bianchi Laura', amountCents: 6000 },
      { type: 'subtotal', label: 'Totale ottobre 2026', amountCents: 10000 },
      { type: 'payment', patient: 'Rossi Mario', amountCents: 4500 },
      { type: 'subtotal', label: 'Totale novembre 2026', amountCents: 4500 },
      { type: 'payment', patient: 'Rossi Mario', amountCents: -500 },
      { type: 'subtotal', label: 'Totale dicembre 2026', amountCents: -500 },
      { type: 'total', label: 'Totale T4 2026', amountCents: 14000 },
    ]);
    expect(data).toMatchObject({ payments: 4, totalCents: 14000, fileBase: 'incassi_t4-2026' });
  });

  it('mese senza subtotali, un solo paziente, CSV per Excel in italiano', () => {
    const data = buildIncomeExport(periodContaining('month', '2026-10-01'), payments, {
      firstName: 'Anna',
      lastName: 'Àlvarez',
    });
    expect(data.fileBase).toBe('incassi_ottobre-2026_alvarez-anna');
    expect(buildIncomeExport(periodContaining('year', '2026-01-01'), [], null).fileBase).toBe(
      'incassi_2026',
    );
    const csv = incomeCsv(data);
    expect(csv.startsWith('\uFEFFPaziente;Importo (€)\r\n')).toBe(true);
    expect(csv).toContain('Àlvarez Anna;40,00\r\n');
    expect(csv).toContain('Totale ottobre 2026;100,00\r\n');
    expect(csv).not.toContain('subtotal');
    expect(slug('D’Amico; "Lùca"')).toBe('d-amico-luca');
  });
});
