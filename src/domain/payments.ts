/**
 * Regole dei pagamenti come **registro degli incassi** (RF-PAG-01…04, 06, 08; C-11).
 * L'app non elabora pagamenti: annota denaro già ricevuto e lo ripartisce sulle sedute.
 * Funzioni pure: niente database, niente orologio implicito.
 */
import { sum, type Cents } from './money';

export const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Contanti',
  card: 'Carta (POS)',
  bank_transfer: 'Bonifico',
};

/** Voce di seduta con il suo residuo, in ordine di data per la ripartizione. */
export interface OpenItem {
  itemId: string;
  startAt: string;
  dueCents: Cents;
  /** Già coperto da altri pagamenti (escluso quello che si sta modificando). */
  allocatedCents: Cents;
}

export interface ItemAllocation {
  itemId: string;
  amountCents: Cents;
}

export function residual(item: Pick<OpenItem, 'dueCents' | 'allocatedCents'>): Cents {
  return Math.max(0, item.dueCents - item.allocatedCents);
}

const byStart = (a: OpenItem, b: OpenItem) =>
  a.startAt === b.startAt ? (a.itemId < b.itemId ? -1 : 1) : a.startAt < b.startAt ? -1 : 1;

/**
 * Proposta di ripartizione (RF-PAG-03 CA1): l'importo copre i residui dalla seduta più vecchia.
 * Quello che avanza non è ripartito e resta come credito del paziente (RF-PAG-08).
 */
export function proposeAllocation(
  amountCents: Cents,
  items: readonly OpenItem[],
): ItemAllocation[] {
  let left = Math.max(0, Math.trunc(amountCents));
  const out: ItemAllocation[] = [];
  for (const item of [...items].sort(byStart)) {
    if (left <= 0) break;
    const take = Math.min(left, residual(item));
    if (take > 0) {
      out.push({ itemId: item.itemId, amountCents: take });
      left -= take;
    }
  }
  return out;
}

export interface PaymentInput {
  amountCents: Cents;
  /** Data di incasso `AAAA-MM-GG` (anche passata). */
  paidOn: string;
  method: PaymentMethod;
  notes?: string | null;
  allocations: ItemAllocation[];
}

export type PaymentError =
  | 'amount_invalid'
  | 'date_invalid'
  | 'method_invalid'
  | 'allocation_invalid'
  | 'allocation_exceeds_amount'
  | 'allocation_exceeds_due'
  | 'notes_too_long';

/** Validazione (RF-PAG-02 CA3, RF-PAG-03 CA2). `items` sono le voci che si possono coprire. */
export function validatePayment(input: PaymentInput, items: readonly OpenItem[]): PaymentError[] {
  const errors: PaymentError[] = [];
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) errors.push('amount_invalid');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn) || Number.isNaN(Date.parse(input.paidOn)))
    errors.push('date_invalid');
  if (!(PAYMENT_METHODS as readonly string[]).includes(input.method)) errors.push('method_invalid');
  if ((input.notes ?? '').length > 500) errors.push('notes_too_long');

  const byId = new Map(items.map((i) => [i.itemId, i]));
  const seen = new Set<string>();
  let invalid = false;
  let overDue = false;
  for (const a of input.allocations) {
    const item = byId.get(a.itemId);
    if (!item || seen.has(a.itemId) || !Number.isInteger(a.amountCents) || a.amountCents <= 0) {
      invalid = true;
      continue;
    }
    seen.add(a.itemId);
    if (a.amountCents > residual(item)) overDue = true;
  }
  if (invalid) errors.push('allocation_invalid');
  if (sum(input.allocations.map((a) => a.amountCents)) > input.amountCents)
    errors.push('allocation_exceeds_amount');
  if (overDue) errors.push('allocation_exceeds_due');
  return errors;
}

/** Parte del pagamento non ripartita: diventa credito del paziente (RF-PAG-08). */
export function unallocated(amountCents: Cents, allocations: readonly ItemAllocation[]): Cents {
  return Math.max(0, amountCents - sum(allocations.map((a) => a.amountCents)));
}

export type PaymentStatus = 'free' | 'unpaid' | 'partial' | 'paid';

/** Stato di pagamento di una seduta dal suo dovuto e da quanto è stato ripartito. */
export function paymentStatus(dueCents: Cents, paidCents: Cents): PaymentStatus {
  if (dueCents <= 0) return 'free';
  if (paidCents <= 0) return 'unpaid';
  return paidCents >= dueCents ? 'paid' : 'partial';
}

/** Pagamento con la parte ancora libera (credito), per "Usa credito". */
export interface CreditSource {
  paymentId: string;
  paidOn: string;
  createdAt: string;
  freeCents: Cents;
}

export interface CreditAllocation extends ItemAllocation {
  paymentId: string;
}

/**
 * "Usa credito" (RF-PAG-08 CA2): le parti libere dei pagamenti già incassati, dalla più vecchia,
 * coprono le voci indicate. Non è un nuovo incasso: si aggiungono solo ripartizioni.
 */
export function allocateCredit(
  sources: readonly CreditSource[],
  items: readonly OpenItem[],
): CreditAllocation[] {
  const free = [...sources]
    .filter((s) => s.freeCents > 0)
    .sort((a, b) =>
      a.paidOn === b.paidOn ? (a.createdAt < b.createdAt ? -1 : 1) : a.paidOn < b.paidOn ? -1 : 1,
    )
    .map((s) => ({ ...s }));
  const out: CreditAllocation[] = [];
  for (const item of [...items].sort(byStart)) {
    let need = residual(item);
    for (const s of free) {
      if (need <= 0) break;
      const take = Math.min(need, s.freeCents);
      if (take <= 0) continue;
      const existing = out.find((o) => o.paymentId === s.paymentId && o.itemId === item.itemId);
      if (existing) existing.amountCents += take;
      else out.push({ paymentId: s.paymentId, itemId: item.itemId, amountCents: take });
      s.freeCents -= take;
      need -= take;
    }
  }
  return out;
}

/** Riepilogo economico del paziente (RF-SCH-01 CA2). */
export interface PatientBalance {
  paidCents: Cents;
  toCollectCents: Cents;
  toCollectFutureCents: Cents;
  creditCents: Cents;
}

export function patientBalance(
  items: readonly (OpenItem & { future: boolean })[],
  payments: readonly { amountCents: Cents; allocatedCents: Cents }[],
  /** Percorsi in corso anticipati o a rate: quanto manca, e quanto di questo è scaduto. */
  plans: readonly { openCents: Cents; overdueCents: Cents }[] = [],
): PatientBalance {
  const open = items.map((i) => ({ r: residual(i), future: i.future }));
  return {
    paidCents: sum(payments.map((p) => p.amountCents)),
    toCollectCents: sum(open.map((o) => o.r)) + sum(plans.map((x) => x.openCents)),
    toCollectFutureCents:
      sum(open.filter((o) => o.future).map((o) => o.r)) +
      sum(plans.map((x) => Math.max(0, x.openCents - x.overdueCents))),
    creditCents: sum(payments.map((p) => Math.max(0, p.amountCents - p.allocatedCents))),
  };
}

/** Primo e ultimo giorno del mese di `date` (`AAAA-MM-GG`), e del mese precedente. */
export function monthBounds(date: string): {
  first: string;
  last: string;
  nextFirst: string;
  prevFirst: string;
  prevLast: string;
} {
  const [y, m] = date.split('-').map(Number) as [number, number];
  const iso = (yy: number, mm: number, dd: number) =>
    `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const daysIn = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
  return {
    first: iso(y, m, 1),
    last: iso(y, m, daysIn(y, m)),
    nextFirst: iso(ny, nm, 1),
    prevFirst: iso(py, pm, 1),
    prevLast: iso(py, pm, daysIn(py, pm)),
  };
}

/** Variazione percentuale rispetto al mese precedente (null se il mese precedente è a zero). */
export function percentChange(current: Cents, previous: Cents): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
