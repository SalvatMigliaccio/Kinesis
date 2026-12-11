import {
  addMonths,
  installmentBalance,
  installmentStatuses,
  installmentsMatchTotal,
  nextInstallmentToPay,
  parseCadence,
  proposeInstallments,
} from './installments';

describe('proposta delle rate', () => {
  it('2 rate mensili di importo uguale (default del mockup)', () => {
    expect(proposeInstallments(90000, 2, { kind: 'monthly' }, '2026-12-01')).toEqual([
      { number: 1, dueOn: '2026-12-01', amountCents: 45000 },
      { number: 2, dueOn: '2027-01-01', amountCents: 45000 },
    ]);
  });

  it('N rate con resto sull’ultima e cadenza a settimane', () => {
    const r = proposeInstallments(10000, 3, parseCadence('weeks:2'), '2026-12-01');
    expect(r.map((x) => [x.dueOn, x.amountCents])).toEqual([
      ['2026-12-01', 3333],
      ['2026-12-15', 3333],
      ['2026-12-29', 3334],
    ]);
    expect(installmentsMatchTotal(r, 10000)).toBe(true);
  });

  it('i mesi corti non fanno saltare la scadenza', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
  });

  it('rifiuta meno di 2 rate e cadenze non valide', () => {
    expect(() => proposeInstallments(1000, 1, { kind: 'monthly' }, '2026-12-01')).toThrow();
    expect(() => parseCadence('weeks:0')).toThrow();
  });
});

describe('stato delle rate', () => {
  const rate = proposeInstallments(90000, 3, { kind: 'monthly' }, '2026-10-01'); // 300 € l'una

  it('copre le rate in ordine di scadenza e distingue scadute e future', () => {
    const s = installmentStatuses(rate, 40000, '2026-12-11');
    expect(s.map((x) => x.state)).toEqual(['paid', 'overdue', 'overdue']);
    expect(s[1]!.coveredCents).toBe(10000);
    expect(installmentBalance(s)).toEqual({ overdue: 50000, future: 0 });
    expect(nextInstallmentToPay(s)?.number).toBe(2);
  });

  it('parziale se coperta in parte ma non ancora scaduta', () => {
    const s = installmentStatuses(rate, 40000, '2026-10-15');
    expect(s.map((x) => x.state)).toEqual(['paid', 'partial', 'due']);
    expect(installmentBalance(s)).toEqual({ overdue: 0, future: 50000 });
  });

  it('tutto pagato', () => {
    const s = installmentStatuses(rate, 90000, '2027-06-01');
    expect(s.every((x) => x.state === 'paid')).toBe(true);
    expect(nextInstallmentToPay(s)).toBeNull();
  });
});
