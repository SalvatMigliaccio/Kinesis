import * as fc from 'fast-check';

import {
  availableOnPlan,
  diffAllocations,
  isEmptyDiff,
  planCoverage,
  type Allocation,
  type CoverageItem,
  type CoveragePayment,
} from './allocation';

const item = (
  id: string,
  startAt: string,
  dueCents: number,
  coveredByOthersCents = 0,
): CoverageItem => ({
  id,
  startAt,
  dueCents,
  coveredByOthersCents,
});
const pay = (id: string, paidOn: string, amountCents: number): CoveragePayment => ({
  id,
  paidOn,
  amountCents,
  createdAt: `${paidOn}T00:00:00Z`,
});

describe('planCoverage', () => {
  it('l’anticipo copre le sedute in ordine di data, comprese le future', () => {
    const items = [
      item('s3', '2026-12-10', 5000),
      item('s1', '2026-12-01', 5000),
      item('s2', '2026-12-05', 5000),
    ];
    expect(planCoverage(items, [pay('a', '2026-11-28', 12000)])).toEqual([
      { paymentId: 'a', itemId: 's1', amountCents: 5000 },
      { paymentId: 'a', itemId: 's2', amountCents: 5000 },
      { paymentId: 'a', itemId: 's3', amountCents: 2000 },
    ]);
  });

  it('più rate si sommano in ordine di incasso', () => {
    const items = [item('s1', '2026-12-01', 5000), item('s2', '2026-12-05', 5000)];
    expect(
      planCoverage(items, [pay('r2', '2027-01-01', 5000), pay('r1', '2026-12-01', 3000)]),
    ).toEqual([
      { paymentId: 'r1', itemId: 's1', amountCents: 3000 },
      { paymentId: 'r2', itemId: 's1', amountCents: 2000 },
      { paymentId: 'r2', itemId: 's2', amountCents: 3000 },
    ]);
  });

  it('non tocca la parte già pagata a seduta', () => {
    const items = [item('s1', '2026-12-01', 5000, 5000), item('s2', '2026-12-05', 5000, 1000)];
    expect(planCoverage(items, [pay('a', '2026-11-28', 10000)])).toEqual([
      { paymentId: 'a', itemId: 's2', amountCents: 4000 },
    ]);
  });

  it('dopo l’eliminazione di una seduta la quota torna disponibile e copre la successiva', () => {
    const payments = [pay('a', '2026-11-28', 10000)];
    const before = planCoverage(
      [item('s1', '2026-12-01', 5000), item('s2', '2026-12-05', 5000)],
      payments,
    );
    const after = planCoverage(
      [item('s2', '2026-12-05', 5000), item('s3', '2026-12-08', 5000)],
      payments,
    );
    expect(availableOnPlan(payments, before)).toBe(0);
    expect(after.map((a) => a.itemId)).toEqual(['s2', 's3']);
    const diff = diffAllocations(before, after);
    expect(diff.remove).toEqual([{ paymentId: 'a', itemId: 's1' }]);
    expect(diff.create).toEqual([{ paymentId: 'a', itemId: 's3', amountCents: 5000 }]);
  });
});

describe('proprietà di planCoverage', () => {
  const items = fc.uniqueArray(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 4 }),
      startAt: fc
        .date({ min: new Date('2026-01-01'), max: new Date('2027-12-31'), noInvalidDate: true })
        .map((d) => d.toISOString()),
      dueCents: fc.integer({ min: 0, max: 20000 }),
      coveredByOthersCents: fc.integer({ min: 0, max: 20000 }),
    }),
    { selector: (i) => i.id, maxLength: 30 },
  );
  const payments = fc.uniqueArray(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 4 }),
      paidOn: fc
        .date({ min: new Date('2026-01-01'), max: new Date('2027-12-31'), noInvalidDate: true })
        .map((d) => d.toISOString().slice(0, 10)),
      amountCents: fc.integer({ min: 1, max: 100000 }),
      createdAt: fc.constant('2026-01-01T00:00:00Z'),
    }),
    { selector: (p) => p.id, maxLength: 8 },
  );

  it('non supera mai il pagato né il residuo di una voce, e non lascia soldi inutilizzati se c’è da coprire', () => {
    fc.assert(
      fc.property(items, payments, (its, pays) => {
        const out = planCoverage(its, pays);
        for (const p of pays) {
          const used = out
            .filter((a) => a.paymentId === p.id)
            .reduce((s, a) => s + a.amountCents, 0);
          if (used > p.amountCents) return false;
        }
        let totalOpen = 0;
        for (const i of its) {
          const open = Math.max(0, i.dueCents - i.coveredByOthersCents);
          totalOpen += open;
          const covered = out
            .filter((a) => a.itemId === i.id)
            .reduce((s, a) => s + a.amountCents, 0);
          if (covered > open) return false;
        }
        const totalPaid = pays.reduce((s, p) => s + p.amountCents, 0);
        const totalUsed = out.reduce((s, a) => s + a.amountCents, 0);
        return totalUsed === Math.min(totalPaid, totalOpen) && out.every((a) => a.amountCents > 0);
      }),
    );
  });

  it('il risultato non dipende dall’ordine in cui arrivano voci e pagamenti', () => {
    fc.assert(
      fc.property(items, payments, (its, pays) => {
        const a = planCoverage(its, pays);
        const b = planCoverage([...its].reverse(), [...pays].reverse());
        return JSON.stringify(a) === JSON.stringify(b);
      }),
    );
  });

  it('applicare il diff porta alla copertura attesa (idempotenza)', () => {
    fc.assert(
      fc.property(items, payments, fc.array(fc.nat(), { maxLength: 5 }), (its, pays, noise) => {
        const desired = planCoverage(its, pays);
        const current: Allocation[] = desired
          .filter((_, i) => !noise.includes(i))
          .map((a, i) => ({ ...a, amountCents: a.amountCents + (i % 2) }));
        const diff = diffAllocations(current, desired);
        const map = new Map(current.map((a) => [`${a.paymentId}|${a.itemId}`, a]));
        for (const r of diff.remove) map.delete(`${r.paymentId}|${r.itemId}`);
        for (const x of [...diff.create, ...diff.update]) map.set(`${x.paymentId}|${x.itemId}`, x);
        return isEmptyDiff(diffAllocations([...map.values()], desired));
      }),
    );
  });
});
