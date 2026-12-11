/**
 * Rate dei percorsi (RF-PIA-07). Lo stato di una rata non si salva: si calcola dalla somma pagata
 * sul percorso, coprendo le rate in ordine di scadenza.
 */
import { splitEvenly, sum, type Cents } from './money';
import { addDays, type LocalDate } from './time';

export type Cadence = { kind: 'monthly' } | { kind: 'weeks'; weeks: number };

export function parseCadence(value: string | null | undefined): Cadence {
  if (!value || value === 'monthly') return { kind: 'monthly' };
  const m = /^weeks:(\d+)$/.exec(value);
  if (m && Number(m[1]) >= 1) return { kind: 'weeks', weeks: Number(m[1]) };
  throw new Error(`Cadenza non valida: ${value}`);
}

export function formatCadence(c: Cadence): string {
  return c.kind === 'monthly' ? 'monthly' : `weeks:${c.weeks}`;
}

/** Aggiunge mesi a una data, fermandosi all'ultimo giorno del mese se serve (31 gen + 1 → 28/29 feb). */
export function addMonths(date: LocalDate, months: number): LocalDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

export interface Installment {
  number: number;
  dueOn: LocalDate;
  amountCents: Cents;
}

/** Proposta di N rate di importo uguale (resto sull'ultima), dalla data della prima. */
export function proposeInstallments(
  total: Cents,
  count: number,
  cadence: Cadence,
  firstDueOn: LocalDate,
): Installment[] {
  if (!Number.isInteger(count) || count < 2) throw new Error('Servono almeno 2 rate');
  return splitEvenly(total, count).map((amountCents, i) => ({
    number: i + 1,
    dueOn:
      cadence.kind === 'monthly'
        ? addMonths(firstDueOn, i)
        : addDays(firstDueOn, i * 7 * cadence.weeks),
    amountCents,
  }));
}

/** Le rate modificate a mano devono sommare al totale del percorso (RF-PIA-07 CA1). */
export function installmentsMatchTotal(
  installments: readonly Installment[],
  total: Cents,
): boolean {
  return sum(installments.map((i) => i.amountCents)) === total;
}

export type InstallmentState = 'paid' | 'partial' | 'due' | 'overdue';

export interface InstallmentStatus extends Installment {
  coveredCents: Cents;
  state: InstallmentState;
}

export function installmentStatuses(
  installments: readonly Installment[],
  paidOnPlan: Cents,
  today: LocalDate,
): InstallmentStatus[] {
  let available = Math.max(0, paidOnPlan);
  return [...installments]
    .sort((a, b) => (a.dueOn === b.dueOn ? a.number - b.number : a.dueOn < b.dueOn ? -1 : 1))
    .map((inst) => {
      const coveredCents = Math.min(available, inst.amountCents);
      available -= coveredCents;
      const state: InstallmentState =
        coveredCents === inst.amountCents
          ? 'paid'
          : inst.dueOn < today
            ? 'overdue'
            : coveredCents > 0
              ? 'partial'
              : 'due';
      return { ...inst, coveredCents, state };
    });
}

/** Da incassare di un percorso a rate, diviso in scaduto e futuro (§4 del modello dati). */
export function installmentBalance(statuses: readonly InstallmentStatus[]): {
  overdue: Cents;
  future: Cents;
} {
  let overdue = 0;
  let future = 0;
  for (const s of statuses) {
    const open = s.amountCents - s.coveredCents;
    if (s.state === 'overdue') overdue += open;
    else future += open;
  }
  return { overdue, future };
}

/** Prossima rata non coperta, proposta da "Registra rata" (RF-PIA-07 CA3). */
export function nextInstallmentToPay(
  statuses: readonly InstallmentStatus[],
): InstallmentStatus | null {
  return statuses.find((s) => s.state !== 'paid') ?? null;
}
