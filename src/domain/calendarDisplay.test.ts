import {
  DEFAULT_CALENDAR_DISPLAY,
  normalizeCalendarDisplay,
  timeslotsFor,
  validateCalendarDisplay,
} from './calendarDisplay';

describe('visualizzazione del calendario', () => {
  it('il default è valido', () => {
    expect(validateCalendarDisplay(DEFAULT_CALENDAR_DISPLAY)).toEqual([]);
  });

  it('rifiuta orari invertiti, nessun giorno visibile e passi non previsti', () => {
    expect(
      validateCalendarDisplay({
        startHour: 20,
        endHour: 8,
        hiddenDays: [0, 1, 2, 3, 4, 5, 6],
        gridStep: 25 as never,
      }),
    ).toEqual(['hours_invalid', 'no_days', 'step_invalid']);
    expect(validateCalendarDisplay({ ...DEFAULT_CALENDAR_DISPLAY, endHour: 25 })).toEqual([
      'hours_invalid',
    ]);
  });

  it('completa i valori salvati e scarta quelli rotti', () => {
    expect(normalizeCalendarDisplay(null)).toEqual(DEFAULT_CALENDAR_DISPLAY);
    expect(normalizeCalendarDisplay({ gridStep: 15 })).toEqual({
      ...DEFAULT_CALENDAR_DISPLAY,
      gridStep: 15,
    });
    expect(normalizeCalendarDisplay({ startHour: 22, endHour: 6 })).toEqual(
      DEFAULT_CALENDAR_DISPLAY,
    );
  });

  it('righe per ora', () => {
    expect([15, 20, 30, 45, 60].map((s) => timeslotsFor(s as never))).toEqual([4, 3, 2, 1, 1]);
  });
});
