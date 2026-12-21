import { groupToCollect, type OpenSessionRow } from './toCollect';

const base = { firstName: 'Mario', lastName: 'Rossi', phoneE164: null };
const now = new Date('2026-12-19T12:00:00Z');

const rows: OpenSessionRow[] = [
  // Rossi: una seduta svolta con due voci aperte e una futura.
  {
    ...base,
    patientId: 'p1',
    appointmentId: 'a1',
    startAt: '2026-12-10T08:00:00Z',
    endAt: '2026-12-10T09:00:00Z',
    treatmentName: 'Tecar',
    residualCents: 3000,
  },
  {
    ...base,
    patientId: 'p1',
    appointmentId: 'a1',
    startAt: '2026-12-10T08:00:00Z',
    endAt: '2026-12-10T09:00:00Z',
    treatmentName: 'Massaggio',
    residualCents: 2000,
  },
  {
    ...base,
    patientId: 'p1',
    appointmentId: 'a2',
    startAt: '2026-12-22T08:00:00Z',
    endAt: '2026-12-22T09:00:00Z',
    treatmentName: 'Tecar',
    residualCents: 5000,
  },
  // Bianchi: solo future, quindi dopo Rossi.
  {
    patientId: 'p2',
    firstName: 'Luca',
    lastName: 'Bianchi',
    phoneE164: '+393330001234',
    appointmentId: 'a3',
    startAt: '2026-12-23T08:00:00Z',
    endAt: '2026-12-23T09:00:00Z',
    treatmentName: 'Tecar',
    residualCents: 4500,
  },
  // Voce già saldata: ignorata.
  {
    ...base,
    patientId: 'p3',
    appointmentId: 'a4',
    startAt: '2026-12-01T08:00:00Z',
    endAt: '2026-12-01T09:00:00Z',
    treatmentName: 'Tecar',
    residualCents: 0,
  },
];

describe('elenco da incassare', () => {
  it('raggruppa per paziente, divide svolte e future, somma i totali', () => {
    const s = groupToCollect(rows, now);
    expect(s).toMatchObject({ totalCents: 14500, pastCents: 5000, futureCents: 9500 });
    expect(s.patients.map((p) => p.lastName)).toEqual(['Rossi', 'Bianchi']);
    const rossi = s.patients[0]!;
    expect(rossi.totalCents).toBe(10000);
    expect(rossi.past).toEqual([
      {
        appointmentId: 'a1',
        startAt: '2026-12-10T08:00:00Z',
        treatments: ['Tecar', 'Massaggio'],
        residualCents: 5000,
        daysAgo: 9,
      },
    ]);
    expect(rossi.future.map((f) => f.appointmentId)).toEqual(['a2']);
  });

  it('nessuna riga: tutto a zero', () => {
    expect(groupToCollect([], now, [])).toEqual({
      patients: [],
      totalCents: 0,
      pastCents: 0,
      futureCents: 0,
    });
  });

  it('percorsi anticipati e a rate: una riga per percorso, scaduto come arretrato', () => {
    const s = groupToCollect([], now, [
      {
        patientId: 'p9',
        firstName: 'Anna',
        lastName: 'Verdi',
        phoneE164: null,
        planId: 'pl1',
        title: 'Lombalgia',
        openCents: 18000,
        overdueCents: 9000,
      },
    ]);
    expect(s).toMatchObject({ totalCents: 18000, pastCents: 9000, futureCents: 9000 });
    expect(s.patients[0]?.plans).toEqual([
      { planId: 'pl1', title: 'Lombalgia', openCents: 18000, overdueCents: 9000 },
    ]);
  });
});
