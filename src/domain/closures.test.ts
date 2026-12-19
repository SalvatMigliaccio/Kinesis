import {
  closureFor,
  DEFAULT_CLOSURE_SETTINGS,
  easterSunday,
  holidayDate,
  normalizeClosureSettings,
  validateClosurePeriod,
} from './closures';

describe('festivi', () => {
  it('Pasqua e Pasquetta', () => {
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2038)).toBe('2038-04-25'); // coincide con la Liberazione
    expect(holidayDate('pasquetta', 2026)).toBe('2026-04-06');
    expect(holidayDate('natale', 2026)).toBe('2026-12-25');
  });
});

describe('giorno di chiusura', () => {
  const settings = { weeklyClosedDays: [0, 3], holidays: DEFAULT_CLOSURE_SETTINGS.holidays };
  const ferie = [{ id: 'f', startOn: '2026-08-10', endOn: '2026-08-21', label: 'Ferie' }];

  it('periodo, festivo e chiusura settimanale, con la precedenza giusta', () => {
    expect(closureFor('2026-08-15', settings, ferie)).toEqual({ kind: 'period', label: 'Ferie' });
    expect(closureFor('2026-12-25', settings, [])).toEqual({ kind: 'holiday', label: 'Natale' });
    expect(closureFor('2026-12-23', settings, [])).toEqual({
      kind: 'weekly',
      label: 'Chiusura settimanale (mercoledì)',
    });
    expect(closureFor('2026-12-22', settings, [])).toBeNull();
  });

  it('un festivo tolto dal professionista non chiude', () => {
    const noStefano = {
      ...settings,
      holidays: settings.holidays.filter((h) => h !== 'santo_stefano'),
    };
    expect(closureFor('2026-12-26', noStefano, [])).toBeNull();
  });

  it('periodo senza descrizione', () => {
    expect(
      closureFor('2027-01-02', settings, [
        { id: 'x', startOn: '2027-01-02', endOn: '2027-01-02', label: ' ' },
      ]),
    ).toEqual({ kind: 'period', label: 'Chiusura' });
  });
});

describe('impostazioni e validazione', () => {
  it('completa e ripulisce i valori salvati', () => {
    expect(normalizeClosureSettings(null)).toEqual(DEFAULT_CLOSURE_SETTINGS);
    expect(
      normalizeClosureSettings({
        weeklyClosedDays: [6, 0, 0, 9],
        holidays: ['natale', 'x' as never],
      }),
    ).toEqual({
      weeklyClosedDays: [0, 6],
      holidays: ['natale'],
    });
  });

  it('valida i periodi', () => {
    expect(
      validateClosurePeriod({ startOn: '2026-08-10', endOn: '2026-08-21', label: 'Ferie' }),
    ).toEqual([]);
    expect(
      validateClosurePeriod({ startOn: '2026-08-21', endOn: '2026-08-10', label: null }),
    ).toEqual(['end_before_start']);
    expect(validateClosurePeriod({ startOn: 'x', endOn: '2026-08-10', label: null })).toEqual([
      'dates_invalid',
    ]);
    expect(
      validateClosurePeriod({ startOn: '2026-01-01', endOn: '2027-06-01', label: 'x'.repeat(61) }),
    ).toEqual(['too_long', 'label_too_long']);
  });
});
