import * as fc from 'fast-check';

import {
  allocateCredit,
  monthBounds,
  percentChange,
  patientBalance,
  paymentStatus,
  proposeAllocation,
  residual,
  unallocated,
  validatePayment,
  type OpenItem,
} from './payments';

const items: OpenItem[] = [
  { itemId: 'b', startAt: '2026-12-10T09:00:00Z', dueCents: 5000, allocatedCents: 0 },
  { itemId: 'a', startAt: '2026-12-03T09:00:00Z', dueCents: 4500, allocatedCents: 2000 },
  { itemId: 'c', startAt: '2026-12-17T09:00:00Z', dueCents: 0, allocatedCents: 0 },
];

describe('ripartizione proposta', () => {
  it('copre i residui dalla seduta più vecchia; l’eccedenza resta libera', () => {
    expect(proposeAllocation(4000, items)).toEqual([
      { itemId: 'a', amountCents: 2500 },
      { itemId: 'b', amountCents: 1500 },
    ]);
    const all = proposeAllocation(10000, items);
    expect(all).toEqual([
      { itemId: 'a', amountCents: 2500 },
      { itemId: 'b', amountCents: 5000 },
    ]);
    expect(unallocated(10000, all)).toBe(2500);
    expect(proposeAllocation(0, items)).toEqual([]);
  });

  it('proprietà: non supera mai importo né residui', () => {
    const arbItems = fc.array(
      fc.record({
        itemId: fc.uuid(),
        startAt: fc
          .date({ min: new Date(2026, 0, 1), max: new Date(2027, 0, 1), noInvalidDate: true })
          .map((d) => d.toISOString()),
        dueCents: fc.integer({ min: 0, max: 20000 }),
        allocatedCents: fc.integer({ min: 0, max: 20000 }),
      }),
      { maxLength: 10 },
    );
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), arbItems, (amount, list) => {
        const unique = list.filter((x, i) => list.findIndex((y) => y.itemId === x.itemId) === i);
        const alloc = proposeAllocation(amount, unique);
        const total = alloc.reduce((s, a) => s + a.amountCents, 0);
        expect(total).toBeLessThanOrEqual(amount);
        for (const a of alloc) {
          const item = unique.find((i) => i.itemId === a.itemId)!;
          expect(a.amountCents).toBeGreaterThan(0);
          expect(a.amountCents).toBeLessThanOrEqual(residual(item));
        }
        expect(
          validatePayment(
            {
              amountCents: Math.max(1, amount),
              paidOn: '2026-12-19',
              method: 'cash',
              allocations: alloc,
            },
            unique,
          ),
        ).toEqual([]);
      }),
    );
  });
});

describe('validazione', () => {
  const ok = { amountCents: 5000, paidOn: '2026-12-19', method: 'card' as const, allocations: [] };
  it('accetta un pagamento senza ripartizioni (tutto credito)', () => {
    expect(validatePayment(ok, items)).toEqual([]);
  });

  it('segnala importo, data, metodo e ripartizioni sbagliate', () => {
    expect(
      validatePayment(
        { ...ok, amountCents: 0, paidOn: '19/12/2026', method: 'satispay' as never },
        items,
      ),
    ).toEqual(['amount_invalid', 'date_invalid', 'method_invalid']);
    expect(
      validatePayment({ ...ok, allocations: [{ itemId: 'b', amountCents: 6000 }] }, items),
    ).toEqual(['allocation_exceeds_amount', 'allocation_exceeds_due']);
    expect(
      validatePayment({ ...ok, allocations: [{ itemId: 'a', amountCents: 3000 }] }, items),
    ).toEqual(['allocation_exceeds_due']);
    expect(
      validatePayment(
        {
          ...ok,
          allocations: [
            { itemId: 'x', amountCents: 100 },
            { itemId: 'b', amountCents: 0 },
          ],
        },
        items,
      ),
    ).toEqual(['allocation_invalid']);
  });
});

describe('stato, credito e saldo', () => {
  it('stato della seduta', () => {
    expect(paymentStatus(0, 0)).toBe('free');
    expect(paymentStatus(5000, 0)).toBe('unpaid');
    expect(paymentStatus(5000, 2000)).toBe('partial');
    expect(paymentStatus(5000, 5000)).toBe('paid');
  });

  it('usa il credito dei pagamenti più vecchi senza superare i residui', () => {
    const alloc = allocateCredit(
      [
        { paymentId: 'p2', paidOn: '2026-12-10', createdAt: '2', freeCents: 3000 },
        { paymentId: 'p1', paidOn: '2026-12-01', createdAt: '1', freeCents: 1000 },
      ],
      [{ itemId: 'b', startAt: '2026-12-10T09:00:00Z', dueCents: 5000, allocatedCents: 2000 }],
    );
    expect(alloc).toEqual([
      { paymentId: 'p1', itemId: 'b', amountCents: 1000 },
      { paymentId: 'p2', itemId: 'b', amountCents: 2000 },
    ]);
  });

  it('riepilogo del paziente con sedute future e credito', () => {
    expect(
      patientBalance(
        [
          { ...items[0]!, future: true },
          { ...items[1]!, future: false },
        ],
        [
          { amountCents: 2000, allocatedCents: 2000 },
          { amountCents: 3000, allocatedCents: 0 },
        ],
      ),
    ).toEqual({
      paidCents: 5000,
      toCollectCents: 7500,
      toCollectFutureCents: 5000,
      creditCents: 3000,
    });
  });
});

describe('mese e variazione', () => {
  it('limiti del mese, anche a gennaio e con febbraio bisestile', () => {
    expect(monthBounds('2026-12-19')).toEqual({
      first: '2026-12-01',
      last: '2026-12-31',
      nextFirst: '2027-01-01',
      prevFirst: '2026-11-01',
      prevLast: '2026-11-30',
    });
    expect(monthBounds('2028-03-05').prevLast).toBe('2028-02-29');
    expect(monthBounds('2027-01-10').prevFirst).toBe('2026-12-01');
  });

  it('variazione percentuale', () => {
    expect(percentChange(12000, 10000)).toBe(20);
    expect(percentChange(5000, 10000)).toBe(-50);
    expect(percentChange(5000, 0)).toBeNull();
  });
});
