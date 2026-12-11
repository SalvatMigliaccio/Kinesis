import {
  PRACTICE_TEMPLATES,
  serviceColor,
  templateServicesToAdd,
  validateTreatment,
  type TreatmentInput,
} from './treatments';

describe('modelli di prestazioni', () => {
  it('ogni modello ha durate valide e tipi noti', () => {
    for (const services of Object.values(PRACTICE_TEMPLATES)) {
      expect(services.length).toBeGreaterThan(0);
      for (const s of services) {
        expect(s.durationMin % 5).toBe(0);
        expect(['visit', 'session', 'check', 'online']).toContain(s.kind);
      }
    }
  });

  it('cambiare modello non duplica le prestazioni già presenti', () => {
    const toAdd = templateServicesToAdd('physio', ['tecarterapia', ' Prima valutazione ']);
    expect(toAdd.map((s) => s.name)).not.toContain('Tecarterapia');
    expect(toAdd.map((s) => s.name)).not.toContain('Prima valutazione');
    expect(toAdd).toHaveLength(PRACTICE_TEMPLATES.physio.length - 2);
  });

  it('il modello "Altro" lascia i prezzi da compilare', () => {
    expect(PRACTICE_TEMPLATES.other.every((s) => s.priceCents === null)).toBe(true);
  });

  it('colore sconosciuto → primo della palette', () => {
    expect(serviceColor('boh').id).toBe('blue-900');
  });
});

describe('validateTreatment', () => {
  const base: TreatmentInput = {
    name: 'Tecarterapia',
    kind: 'session',
    priceCents: 5000,
    durationMin: 45,
    color: 'blue-900',
  };

  it('valida', () => {
    expect(validateTreatment(base, [])).toEqual([]);
  });

  it('prezzo mancante, durata non valida, nome duplicato', () => {
    expect(
      validateTreatment({ ...base, priceCents: null, durationMin: 47 }, ['TECARTERAPIA']),
    ).toEqual(['price_required', 'duration_invalid', 'name_duplicate']);
  });
});
