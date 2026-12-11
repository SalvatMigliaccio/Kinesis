import {
  appointmentTotal,
  canDrag,
  durationMinutes,
  floorToStep,
  endFromDuration,
  needsUpdate,
  parseTime,
  pastScheduled,
  roundUpToStep,
  shortPatientLabel,
  validateAppointment,
} from './appointments';

const base = {
  patientId: 'p1',
  startAt: '2026-11-03T09:00:00.000Z',
  durationMin: 45,
  items: [{ treatmentTypeId: 't1', dueCents: 5000 }],
};

describe('validateAppointment', () => {
  it('accetta un appuntamento completo, anche gratuito', () => {
    expect(validateAppointment(base)).toEqual([]);
    expect(
      validateAppointment({ ...base, items: [{ treatmentTypeId: 't1', dueCents: 0 }] }),
    ).toEqual([]);
  });

  it('segnala i campi mancanti o sbagliati', () => {
    expect(
      validateAppointment({ ...base, patientId: '', items: [], durationMin: 0, startAt: 'x' }),
    ).toEqual(['patient_required', 'items_required', 'duration_invalid', 'start_invalid']);
    expect(
      validateAppointment({ ...base, items: [{ treatmentTypeId: 't', dueCents: -1 }] }),
    ).toEqual(['price_invalid']);
    expect(validateAppointment({ ...base, durationMin: 8 * 60 + 1 })).toEqual(['duration_invalid']);
    expect(validateAppointment({ ...base, notes: 'x'.repeat(501) })).toEqual(['notes_too_long']);
  });
});

describe('durate e orari', () => {
  it('fine e durata sono coerenti, anche al cambio dell’ora legale', () => {
    // 25 ottobre 2026: in Italia l'ora torna indietro alle 3; la durata resta reale.
    const start = '2026-10-25T00:30:00.000Z';
    const end = endFromDuration(start, 90);
    expect(end).toBe('2026-10-25T02:00:00.000Z');
    expect(durationMinutes(start, end)).toBe(90);
  });

  it('arrotonda in avanti al passo', () => {
    expect(roundUpToStep(new Date('2026-11-03T09:07:00Z'), 30).toISOString()).toBe(
      '2026-11-03T09:30:00.000Z',
    );
    expect(roundUpToStep(new Date('2026-11-03T09:30:00Z'), 30).toISOString()).toBe(
      '2026-11-03T09:30:00.000Z',
    );
  });

  it('interpreta l’ora', () => {
    expect(parseTime('9:05')).toBe('09:05');
    expect(parseTime('18.30')).toBe('18:30');
    expect(parseTime('24:00')).toBeUndefined();
    expect(parseTime('9')).toBeUndefined();
  });
});

describe('stati', () => {
  const now = new Date('2026-11-03T12:00:00Z');
  it('un passato programmato va aggiornato, uno svolto no', () => {
    expect(needsUpdate('scheduled', '2026-11-03T11:00:00Z', now)).toBe(true);
    expect(needsUpdate('scheduled', '2026-11-03T13:00:00Z', now)).toBe(false);
    expect(needsUpdate('done', '2026-11-03T11:00:00Z', now)).toBe(false);
  });

  it('seleziona i passati da segnare svolti in blocco', () => {
    const list = [
      { id: 'a', status: 'scheduled' as const, endAt: '2026-11-03T10:00:00Z' },
      { id: 'b', status: 'done' as const, endAt: '2026-11-03T10:00:00Z' },
      { id: 'c', status: 'scheduled' as const, endAt: '2026-11-03T15:00:00Z' },
    ];
    expect(pastScheduled(list, now).map((a) => a.id)).toEqual(['a']);
  });

  it('solo i programmati si trascinano', () => {
    expect(canDrag('scheduled')).toBe(true);
    expect(canDrag('done')).toBe(false);
  });
});

describe('presentazione', () => {
  it('somma le voci', () => {
    expect(appointmentTotal([{ dueCents: 4500 }, { dueCents: 3000 }])).toBe(7500);
  });

  it('etichetta breve del paziente', () => {
    expect(shortPatientLabel('Rossi', 'mario')).toBe('Rossi M.');
    expect(shortPatientLabel('Rossi', ' ')).toBe('Rossi');
  });

  it('aggancia il punto toccato alla griglia', () => {
    expect(floorToStep(new Date('2026-11-03T15:13:00Z'), 15).toISOString()).toBe(
      '2026-11-03T15:00:00.000Z',
    );
  });
});
