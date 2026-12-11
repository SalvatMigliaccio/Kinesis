/**
 * Ripartizione dei pagamenti di un percorso sulle sue voci (ADR-14, docs/04-modello-dati.md §5.4).
 * `planCoverage` calcola la copertura attesa; `diffAllocations` dice cosa cambiare rispetto alle
 * ripartizioni salvate. Insieme formano `reconcilePlan`, che è idempotente.
 */
import type { Cents } from './money';

export interface CoverageItem {
  id: string;
  startAt: string;
  dueCents: Cents;
  /** Quota già coperta da pagamenti **senza** percorso (es. "Segna pagato"): non si tocca. */
  coveredByOthersCents: Cents;
}

export interface CoveragePayment {
  id: string;
  paidOn: string;
  amountCents: Cents;
  /** Per un ordine stabile a parità di data. */
  createdAt: string;
}

export interface Allocation {
  paymentId: string;
  itemId: string;
  amountCents: Cents;
}

const byDateThenId =
  <T extends { id: string }>(date: (x: T) => string) =>
  (a: T, b: T) =>
    date(a) === date(b) ? (a.id < b.id ? -1 : 1) : date(a) < date(b) ? -1 : 1;

/**
 * Copertura attesa: le voci con residuo, in ordine di inizio della seduta (comprese le future),
 * vengono coperte dai pagamenti del percorso in ordine di incasso.
 */
export function planCoverage(
  items: readonly CoverageItem[],
  payments: readonly CoveragePayment[],
): Allocation[] {
  const queue = [...items]
    .sort(byDateThenId((i) => i.startAt))
    .map((i) => ({ id: i.id, open: Math.max(0, i.dueCents - i.coveredByOthersCents) }));
  const pays = [...payments]
    .sort((a, b) =>
      a.paidOn === b.paidOn
        ? a.createdAt < b.createdAt
          ? -1
          : a.createdAt > b.createdAt
            ? 1
            : a.id < b.id
              ? -1
              : 1
        : a.paidOn < b.paidOn
          ? -1
          : 1,
    )
    .map((p) => ({ id: p.id, left: Math.max(0, p.amountCents) }));

  const out: Allocation[] = [];
  let qi = 0;
  for (const pay of pays) {
    while (pay.left > 0 && qi < queue.length) {
      const item = queue[qi]!;
      if (item.open === 0) {
        qi++;
        continue;
      }
      const amount = Math.min(pay.left, item.open);
      out.push({ paymentId: pay.id, itemId: item.id, amountCents: amount });
      pay.left -= amount;
      item.open -= amount;
      if (item.open === 0) qi++;
    }
  }
  return out;
}

/** Importo dei pagamenti del percorso non ancora usato da voci: "disponibile sul percorso". */
export function availableOnPlan(
  payments: readonly CoveragePayment[],
  allocations: readonly Allocation[],
): Cents {
  const paid = payments.reduce((a, p) => a + p.amountCents, 0);
  const used = allocations.reduce((a, x) => a + x.amountCents, 0);
  return Math.max(0, paid - used);
}

export interface AllocationDiff {
  create: Allocation[];
  update: Allocation[];
  remove: { paymentId: string; itemId: string }[];
}

const key = (a: { paymentId: string; itemId: string }) => `${a.paymentId}\u0000${a.itemId}`;

export function diffAllocations(
  current: readonly Allocation[],
  desired: readonly Allocation[],
): AllocationDiff {
  const cur = new Map(current.map((a) => [key(a), a]));
  const des = new Map(desired.map((a) => [key(a), a]));
  const diff: AllocationDiff = { create: [], update: [], remove: [] };
  for (const [k, d] of des) {
    const c = cur.get(k);
    if (!c) diff.create.push(d);
    else if (c.amountCents !== d.amountCents) diff.update.push(d);
  }
  for (const [k, c] of cur) {
    if (!des.has(k)) diff.remove.push({ paymentId: c.paymentId, itemId: c.itemId });
  }
  return diff;
}

export function isEmptyDiff(d: AllocationDiff): boolean {
  return d.create.length === 0 && d.update.length === 0 && d.remove.length === 0;
}
