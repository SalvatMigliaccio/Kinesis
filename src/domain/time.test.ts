import {
  addDays,
  formatItalianDate,
  formatLocalDateShort,
  maskItalianDate,
  monthGridDays,
  parseItalianDate,
  instantToLocalDate,
  instantToLocalTime,
  isoWeekday,
  localToInstant,
  periodContaining,
  samePeriodLastYear,
  shiftPeriod,
} from './time';

describe('conversioni con Europe/Rome', () => {
  it('ora solare e ora legale', () => {
    expect(localToInstant('2026-01-15', '18:00')).toBe('2026-01-15T17:00:00.000Z');
    expect(localToInstant('2026-07-15', '18:00')).toBe('2026-07-15T16:00:00.000Z');
  });

  it('le 18:00 restano le 18:00 attraverso il cambio dell’ora (29 marzo e 25 ottobre 2026)', () => {
    for (const d of [
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
      '2026-10-24',
      '2026-10-25',
      '2026-10-26',
    ]) {
      const instant = localToInstant(d, '18:00');
      expect(instantToLocalDate(instant)).toBe(d);
      expect(instantToLocalTime(instant)).toBe('18:00');
    }
  });

  it('la data locale di un istante vicino alla mezzanotte', () => {
    expect(instantToLocalDate('2026-12-31T23:30:00Z')).toBe('2027-01-01');
  });

  it('addDays e isoWeekday', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(isoWeekday('2026-12-07')).toBe(1); // lunedì
    expect(isoWeekday('2026-12-13')).toBe(7); // domenica
  });
});

describe('periodi', () => {
  it('settimana da lunedì a domenica', () => {
    const w = periodContaining('week', '2026-12-10');
    expect([w.startOn, w.endOn]).toEqual(['2026-12-07', '2026-12-14']);
    expect(w.label).toBe('7 – 13 dic 2026');
    expect(w.key).toBe('2026-W50');
    expect(w.startAt).toBe('2026-12-06T23:00:00.000Z');
  });

  it('settimana a cavallo di due mesi e numero ISO di inizio anno', () => {
    const w = periodContaining('week', '2026-12-31');
    expect(w.label).toBe('28 dic – 3 gen 2027');
    expect(w.key).toBe('2026-W53');
    expect(periodContaining('week', '2027-01-04').key).toBe('2027-W01');
  });

  it('trimestri T1–T4', () => {
    expect(periodContaining('quarter', '2026-02-15')).toMatchObject({
      startOn: '2026-01-01',
      endOn: '2026-04-01',
      key: '2026-T1',
      label: 'T1 2026 · gen – mar',
    });
    expect(periodContaining('quarter', '2026-11-30')).toMatchObject({
      startOn: '2026-10-01',
      endOn: '2027-01-01',
      key: '2026-T4',
      label: 'T4 2026 · ott – dic',
    });
  });

  it('il trimestre usa i confini locali, non quelli UTC', () => {
    const t2 = periodContaining('quarter', '2026-04-01');
    expect(t2.startAt).toBe('2026-03-31T22:00:00.000Z'); // 1 aprile 00:00 ora legale
  });

  it('mese e anno', () => {
    expect(periodContaining('month', '2026-11-03')).toMatchObject({
      startOn: '2026-11-01',
      endOn: '2026-12-01',
      label: 'novembre 2026',
      key: '2026-11',
    });
    expect(periodContaining('year', '2026-06-01')).toMatchObject({
      startOn: '2026-01-01',
      endOn: '2027-01-01',
      key: '2026',
    });
  });

  it('periodo precedente, successivo e stesso periodo dell’anno prima', () => {
    const t1 = periodContaining('quarter', '2026-01-10');
    expect(shiftPeriod(t1, -1).key).toBe('2025-T4');
    expect(shiftPeriod(t1, 2).key).toBe('2026-T3');
    expect(shiftPeriod(periodContaining('month', '2026-12-15'), 1).key).toBe('2027-01');
    expect(shiftPeriod(periodContaining('week', '2026-12-10'), -1).startOn).toBe('2026-11-30');
    expect(samePeriodLastYear(periodContaining('quarter', '2026-11-30')).key).toBe('2025-T4');
  });
});

describe('formatLocalDateShort', () => {
  it('formato dei mockup', () => {
    expect(formatLocalDateShort('2026-11-03')).toBe('3 nov 2026');
  });
});

describe('date gg/mm/aaaa', () => {
  it('formatta e interpreta', () => {
    expect(formatItalianDate('2026-11-03')).toBe('03/11/2026');
    expect(formatItalianDate(null)).toBe('');
    expect(parseItalianDate('03/11/2026')).toBe('2026-11-03');
    expect(parseItalianDate('3.11.2026')).toBe('2026-11-03');
    expect(parseItalianDate('29/02/2028')).toBe('2028-02-29');
    expect(parseItalianDate('')).toBeNull();
  });

  it('rifiuta date inesistenti o fuori formato', () => {
    for (const bad of [
      '31/02/2026',
      '29/02/2026',
      '00/01/2026',
      '12/13/2026',
      '2026-11-03',
      '1/1/26',
    ]) {
      expect(parseItalianDate(bad)).toBeUndefined();
    }
  });

  it('inserisce le barre mentre si scrive', () => {
    expect(maskItalianDate('0')).toBe('0');
    expect(maskItalianDate('031')).toBe('03/1');
    expect(maskItalianDate('03112026')).toBe('03/11/2026');
    expect(maskItalianDate('03/11/2026999')).toBe('03/11/2026');
  });
});

describe('griglia del selettore di data', () => {
  it('parte dal lunedì e copre 6 settimane', () => {
    // 1 dicembre 2026 è un martedì: la griglia parte da lunedì 30 novembre.
    const days = monthGridDays(2026, 12);
    expect(days).toHaveLength(42);
    expect(days[0]).toBe('2026-11-30');
    expect(days[1]).toBe('2026-12-01');
    expect(days[41]).toBe('2027-01-10');
    // Febbraio 2027 inizia di lunedì.
    expect(monthGridDays(2027, 2)[0]).toBe('2027-02-01');
  });
});
