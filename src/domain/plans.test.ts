import {
  sessionNumbers,
  validatePlan,
  expectedEndOn,
  generatePlanSessions,
  minSessionsCount,
  planProgress,
  planTotal,
  totalSessions,
  type PlanLine,
} from './plans';
import { instantToLocalTime } from './time';

// Percorso del mockup: Prima valutazione ×1, Tecarterapia ×10, Rieducazione ×6.
const lines: PlanLine[] = [
  {
    id: 'teca',
    treatmentTypeId: 'tt-teca',
    sessionsCount: 10,
    agreedPriceCents: 5000,
    durationMin: 45,
    position: 1,
  },
  {
    id: 'valu',
    treatmentTypeId: 'tt-valu',
    sessionsCount: 1,
    agreedPriceCents: 4000,
    durationMin: 45,
    position: 0,
  },
  {
    id: 'riab',
    treatmentTypeId: 'tt-riab',
    sessionsCount: 6,
    agreedPriceCents: 6000,
    durationMin: 60,
    position: 2,
  },
];
const slots = [
  { weekday: 1, time: '18:00' },
  { weekday: 4, time: '17:30' },
];

describe('totali del percorso', () => {
  it('somma appuntamenti × prezzo unitario', () => {
    expect(totalSessions(lines)).toBe(17);
    expect(planTotal(lines)).toBe(4000 + 50000 + 36000);
  });
});

describe('generatePlanSessions', () => {
  const all = generatePlanSessions({ lines, alreadyUsed: {}, fromOn: '2026-12-01', slots });

  it('genera una seduta per prestazione, con le righe in ordine', () => {
    expect(all).toHaveLength(17);
    expect(all.map((s) => s.lineId)).toEqual([
      'valu',
      ...Array(10).fill('teca'),
      ...Array(6).fill('riab'),
    ]);
    expect(all[0]).toMatchObject({
      date: '2026-12-03',
      time: '17:30',
      dueCents: 4000,
      sessionNumber: 1,
    });
    expect(all[1]).toMatchObject({
      date: '2026-12-07',
      time: '18:00',
      lineId: 'teca',
      sessionNumber: 1,
    });
    expect(all[16]).toMatchObject({ lineId: 'riab', sessionNumber: 6 });
  });

  it('rispetta solo i giorni scelti e la durata della riga', () => {
    for (const s of all) {
      const wd = new Date(`${s.date}T12:00:00Z`).getUTCDay();
      expect([1, 4]).toContain(wd);
      const minutes = (Date.parse(s.endAt) - Date.parse(s.startAt)) / 60_000;
      expect(minutes).toBe(s.lineId === 'riab' ? 60 : 45);
    }
  });

  it('mantiene l’orario locale attraverso il cambio dell’ora legale', () => {
    const sessions = generatePlanSessions({
      lines: [{ ...lines[0]!, sessionsCount: 6 }],
      alreadyUsed: {},
      fromOn: '2026-10-12',
      slots: [{ weekday: 1, time: '18:00' }],
    });
    expect(sessions.map((s) => s.date)).toContain('2026-10-26'); // dopo il cambio del 25 ottobre
    for (const s of sessions) expect(instantToLocalTime(s.startAt)).toBe('18:00');
  });

  it('genera solo le prossime k sedute e riprende dalle successive', () => {
    const first = generatePlanSessions({
      lines,
      alreadyUsed: {},
      fromOn: '2026-12-01',
      slots,
      limit: 4,
    });
    expect(first.map((s) => s.lineId)).toEqual(['valu', 'teca', 'teca', 'teca']);
    const used = { valu: 1, teca: 3 };
    const next = generatePlanSessions({
      lines,
      alreadyUsed: used,
      fromOn: '2026-12-15',
      slots,
      limit: 2,
    });
    expect(next.map((s) => [s.lineId, s.sessionNumber])).toEqual([
      ['teca', 4],
      ['teca', 5],
    ]);
  });

  it('due orari nello stesso giorno sono in ordine', () => {
    const s = generatePlanSessions({
      lines: [lines[1]!, lines[0]!],
      alreadyUsed: {},
      fromOn: '2026-12-07',
      slots: [
        { weekday: 1, time: '18:00' },
        { weekday: 1, time: '09:00' },
      ],
      limit: 2,
    });
    expect(s.map((x) => x.time)).toEqual(['09:00', '18:00']);
  });

  it('niente da generare se le righe sono già prenotate', () => {
    expect(
      generatePlanSessions({
        lines,
        alreadyUsed: { valu: 1, teca: 10, riab: 6 },
        fromOn: '2026-12-01',
        slots,
      }),
    ).toEqual([]);
  });

  it('rifiuta giorni non validi', () => {
    expect(() =>
      generatePlanSessions({ lines, alreadyUsed: {}, fromOn: '2026-12-01', slots: [] }),
    ).toThrow();
    expect(() =>
      generatePlanSessions({
        lines,
        alreadyUsed: {},
        fromOn: '2026-12-01',
        slots: [{ weekday: 8, time: '10:00' }],
      }),
    ).toThrow();
  });

  it('calcola la fine prevista', () => {
    expect(expectedEndOn({ lines, alreadyUsed: {}, fromOn: '2026-12-01', slots })).toBe(
      all.at(-1)!.date,
    );
  });
});

describe('planProgress', () => {
  it('conta svolte, prenotate e da prenotare per riga e in totale', () => {
    const progress = planProgress(lines, [
      { lineId: 'valu', status: 'done' },
      { lineId: 'teca', status: 'done' },
      { lineId: 'teca', status: 'done' },
      { lineId: 'teca', status: 'done' },
      { lineId: 'teca', status: 'scheduled' },
    ]);
    expect(progress).toMatchObject({
      done: 4,
      booked: 1,
      toBook: 12,
      total: 17,
      fullyBooked: false,
      completed: false,
    });
    const teca = progress.lines.find((l) => l.lineId === 'teca')!;
    expect(teca).toMatchObject({ done: 3, booked: 1, toBook: 6, remaining: 7, overbooked: 0 });
    expect(minSessionsCount(teca)).toBe(4);
  });

  it('segnala le sedute oltre il numero previsto', () => {
    const p = planProgress(
      [lines[1]!],
      [
        { lineId: 'valu', status: 'done' },
        { lineId: 'valu', status: 'scheduled' },
      ],
    );
    expect(p.lines[0]).toMatchObject({ overbooked: 1, toBook: 0 });
    expect(p.fullyBooked).toBe(true);
    expect(p.completed).toBe(true);
  });
});

describe('validazione del percorso e numero della seduta', () => {
  const line = {
    treatmentTypeId: 't1',
    sessionsCount: 10,
    agreedPriceCents: 4500,
    durationMin: 45,
  };
  const base = {
    title: 'Spalla dx',
    startOn: '2027-01-11',
    weeklyFrequency: 2,
    paymentMode: 'per_session' as const,
    lines: [line],
  };

  it('accetta un percorso a seduta e uno a rate con la somma giusta', () => {
    expect(validatePlan(base)).toEqual([]);
    expect(
      validatePlan({
        ...base,
        paymentMode: 'installments',
        installments: [
          { dueOn: '2027-01-11', amountCents: 22500 },
          { dueOn: '2027-02-11', amountCents: 22500 },
        ],
      }),
    ).toEqual([]);
  });

  it('segnala gli errori', () => {
    expect(
      validatePlan({
        ...base,
        title: ' ',
        weeklyFrequency: 8,
        lines: [line, { ...line, sessionsCount: 0, durationMin: 2 }],
      }),
    ).toEqual([
      'title_required',
      'frequency_invalid',
      'line_duplicate',
      'sessions_invalid',
      'duration_invalid',
    ]);
    expect(validatePlan({ ...base, lines: [] })).toEqual(['lines_required']);
    expect(
      validatePlan({
        ...base,
        paymentMode: 'installments',
        installments: [{ dueOn: '2027-01-11', amountCents: 45000 }],
      }),
    ).toEqual(['installments_count']);
    expect(
      validatePlan({
        ...base,
        paymentMode: 'installments',
        installments: [
          { dueOn: '2027-01-11', amountCents: 20000 },
          { dueOn: '2027-02-11', amountCents: 20000 },
        ],
      }),
    ).toEqual(['installments_total']);
  });

  it('numera le sedute per riga in ordine di data', () => {
    const n = sessionNumbers([
      { itemId: 'b', lineId: 'L1', startAt: '2027-01-14T08:00:00Z' },
      { itemId: 'a', lineId: 'L1', startAt: '2027-01-11T08:00:00Z' },
      { itemId: 'c', lineId: 'L2', startAt: '2027-01-12T08:00:00Z' },
    ]);
    expect([n.get('a'), n.get('b'), n.get('c')]).toEqual([1, 2, 1]);
  });
});
