import {
  ADVANCE_LABEL,
  buildIncomeExport,
  incomeCsv,
  REFUND_LABEL,
  slug,
  type ExportPayment,
} from './incomeExport';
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
  const alloc = (itemId: string, startAt: string, amountCents: number, name = 'Tecarterapia') => ({
    itemId,
    startAt,
    treatmentName: name,
    amountCents,
  });
  const payments: ExportPayment[] = [
    {
      ...pay('2026-11-03', 9000, ['p1', 'Mario', 'Rossi'], 'card'),
      allocations: [
        alloc('b', '2026-11-03T09:00:00Z', 4500),
        alloc('a', '2026-10-27T08:30:00Z', 4500),
      ],
    },
    { ...pay('2026-11-20', 3000, ['p1', 'Mario', 'Rossi']), allocations: [] },
    {
      ...pay('2026-10-20', 6000, ['p2', 'Laura', 'Bianchi'], 'bank_transfer'),
      allocations: [alloc('c', '2026-10-20T15:00:00Z', 6000, 'Massaggio')],
    },
    {
      ...pay('2026-10-20', 4000, ['p3', 'Anna', 'Àlvarez']),
      allocations: [alloc('d', '2026-10-13T07:00:00Z', 4000)],
    },
    { ...pay('2026-12-01', 500, ['p1', 'Mario', 'Rossi'], 'cash', 'refund'), allocations: [] },
  ];

  it('trimestre: una riga per prestazione con data e ora, accorpato per paziente', () => {
    const data = buildIncomeExport(periodContaining('quarter', '2026-11-15'), payments, null);
    expect(data).toMatchObject({
      payments: 5,
      services: 4,
      patients: 3,
      totalCents: 21500,
      fileBase: 'incassi_t4-2026',
      bucketKind: 'month',
    });
    expect(
      data.lines.map((l) => [
        l.paidOn,
        l.patient,
        l.service,
        l.serviceOn,
        l.serviceTime,
        l.amountCents,
      ]),
    ).toEqual([
      ['2026-10-20', 'Àlvarez Anna', 'Tecarterapia', '2026-10-13', '09:00', 4000],
      ['2026-10-20', 'Bianchi Laura', 'Massaggio', '2026-10-20', '17:00', 6000],
      ['2026-11-03', 'Rossi Mario', 'Tecarterapia', '2026-10-27', '09:30', 4500],
      ['2026-11-03', 'Rossi Mario', 'Tecarterapia', '2026-11-03', '10:00', 4500],
      ['2026-11-20', 'Rossi Mario', ADVANCE_LABEL, null, null, 3000],
      ['2026-12-01', 'Rossi Mario', REFUND_LABEL, null, null, -500],
    ]);
    expect(data.byPatient.map((p) => [p.patient, p.payments, p.services, p.totalCents])).toEqual([
      ['Rossi Mario', 3, 2, 11500],
      ['Bianchi Laura', 1, 1, 6000],
      ['Àlvarez Anna', 1, 1, 4000],
    ]);
    expect(data.byPatient[0]!.lines).toHaveLength(4);
    expect(data.byPatient[0]!.share).toBeCloseTo(11500 / 21500);
    expect(data.buckets).toEqual([
      { label: 'ottobre 2026', payments: 2, totalCents: 10000 },
      { label: 'novembre 2026', payments: 2, totalCents: 12000 },
      { label: 'dicembre 2026', payments: 1, totalCents: -500 },
    ]);
    expect(data.byMethod.map((m) => [m.method, m.payments, m.totalCents])).toEqual([
      ['cash', 3, 6500],
      ['card', 1, 9000],
      ['bank_transfer', 1, 6000],
    ]);
  });

  it('mese per settimane, un solo paziente, CSV per Excel in italiano', () => {
    const data = buildIncomeExport(periodContaining('month', '2026-10-01'), payments, {
      firstName: 'Anna',
      lastName: 'Àlvarez',
    });
    expect(data.fileBase).toBe('incassi_ottobre-2026_alvarez-anna');
    expect(data.bucketKind).toBe('week');
    expect(data.buckets[0]!.label).toBe('01/10–04/10');
    expect(buildIncomeExport(periodContaining('year', '2026-01-01'), [], null).fileBase).toBe(
      'incassi_2026',
    );
    const csv = incomeCsv(data);
    expect(
      csv.startsWith(
        '\uFEFFData incasso;Paziente;Prestazione;Data prestazione;Ora;Metodo;Importo (€)\r\n',
      ),
    ).toBe(true);
    expect(csv).toContain(
      '20/10/2026;Àlvarez Anna;Tecarterapia;13/10/2026;09:00;Contanti;40,00\r\n',
    );
    expect(csv).toContain('Totale ottobre 2026;;;;;;100,00\r\n');
    expect(slug('D’Amico; "Lùca"')).toBe('d-amico-luca');
  });
});
