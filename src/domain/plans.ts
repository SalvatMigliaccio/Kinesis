/**
 * Percorsi (piani di trattamento): totali, avanzamento e generazione delle sedute
 * (RF-PIA-01…05, docs/04-modello-dati.md §5.5). Funzioni pure.
 */
import { sum, type Cents } from './money';
import { addDays, isoWeekday, localToInstant, type LocalDate, type LocalTime } from './time';

export interface PlanLine {
  id: string;
  treatmentTypeId: string;
  sessionsCount: number;
  agreedPriceCents: Cents;
  durationMin: number;
  position: number;
}

export interface WeeklySlot {
  /** 1 = lunedì … 7 = domenica. */
  weekday: number;
  time: LocalTime;
}

export function lineTotal(line: PlanLine): Cents {
  return line.sessionsCount * line.agreedPriceCents;
}

export function planTotal(lines: readonly PlanLine[]): Cents {
  return sum(lines.map(lineTotal));
}

export function totalSessions(lines: readonly PlanLine[]): number {
  return lines.reduce((a, l) => a + l.sessionsCount, 0);
}

/** Voce di seduta già associata a una riga, con lo stato del suo appuntamento. */
export interface LineItem {
  lineId: string;
  status: 'scheduled' | 'done';
}

export interface LineProgress {
  lineId: string;
  done: number;
  booked: number;
  toBook: number;
  remaining: number;
  /** Voci associate oltre il numero previsto (propone l'aumento, RF-PIA-04 CA3). */
  overbooked: number;
}

export interface PlanProgress {
  lines: LineProgress[];
  done: number;
  booked: number;
  toBook: number;
  total: number;
  fullyBooked: boolean;
  completed: boolean;
}

export function planProgress(lines: readonly PlanLine[], items: readonly LineItem[]): PlanProgress {
  const byLine = lines.map((line): LineProgress => {
    const own = items.filter((i) => i.lineId === line.id);
    const done = own.filter((i) => i.status === 'done').length;
    const booked = own.length - done;
    const used = done + booked;
    return {
      lineId: line.id,
      done,
      booked,
      toBook: Math.max(0, line.sessionsCount - used),
      remaining: Math.max(0, line.sessionsCount - done),
      overbooked: Math.max(0, used - line.sessionsCount),
    };
  });
  const total = totalSessions(lines);
  const done = byLine.reduce((a, l) => a + l.done, 0);
  const booked = byLine.reduce((a, l) => a + l.booked, 0);
  const toBook = byLine.reduce((a, l) => a + l.toBook, 0);
  return {
    lines: byLine,
    done,
    booked,
    toBook,
    total,
    fullyBooked: total > 0 && toBook === 0,
    completed: total > 0 && byLine.every((l) => l.remaining === 0),
  };
}

/** Riduzione consentita fino a svolte + prenotate (RF-PIA-05 CA1). */
export function minSessionsCount(progress: LineProgress): number {
  return Math.max(1, progress.done + progress.booked);
}

export interface GeneratedSession {
  date: LocalDate;
  time: LocalTime;
  startAt: string;
  endAt: string;
  lineId: string;
  treatmentTypeId: string;
  dueCents: Cents;
  /** Numero della seduta all'interno della sua riga (1-based), contando quelle già prenotate. */
  sessionNumber: number;
}

export interface GenerateInput {
  lines: readonly PlanLine[];
  /** Sedute già associate a ogni riga (svolte + prenotate), per non generarle di nuovo. */
  alreadyUsed: Readonly<Record<string, number>>;
  /** Prima data da considerare (compresa). */
  fromOn: LocalDate;
  slots: readonly WeeklySlot[];
  /** Numero massimo di sedute da generare (le prossime k); default: tutte. */
  limit?: number;
}

const MAX_DAYS_SCANNED = 3 * 366;

/**
 * Genera le sedute di un percorso (A-36 rivista con il mockup): ogni appuntamento ha **una** prestazione
 * e le righe si prenotano **in ordine di `position`**. Gli orari sono locali Europe/Rome, quindi una
 * seduta alle 18:00 resta alle 18:00 anche dopo il cambio dell'ora legale.
 */
export function generatePlanSessions(input: GenerateInput): GeneratedSession[] {
  if (input.slots.length === 0) throw new Error('Serve almeno un giorno della settimana');
  for (const s of input.slots) {
    if (!Number.isInteger(s.weekday) || s.weekday < 1 || s.weekday > 7) {
      throw new Error(`Giorno della settimana non valido: ${s.weekday}`);
    }
  }
  const queue = [...input.lines]
    .sort((a, b) => a.position - b.position)
    .map((line) => {
      const used = input.alreadyUsed[line.id] ?? 0;
      return { line, used, left: Math.max(0, line.sessionsCount - used) };
    });
  const totalLeft = queue.reduce((a, q) => a + q.left, 0);
  const target = Math.min(totalLeft, input.limit ?? totalLeft);
  const slotsByDay = new Map<number, LocalTime[]>();
  for (const s of input.slots) {
    slotsByDay.set(s.weekday, [...(slotsByDay.get(s.weekday) ?? []), s.time].sort());
  }

  const out: GeneratedSession[] = [];
  let day = input.fromOn;
  for (let scanned = 0; out.length < target && scanned < MAX_DAYS_SCANNED; scanned++) {
    for (const time of slotsByDay.get(isoWeekday(day)) ?? []) {
      if (out.length >= target) break;
      const current = queue.find((q) => q.left > 0);
      if (!current) break;
      const startAt = localToInstant(day, time);
      const endAt = new Date(Date.parse(startAt) + current.line.durationMin * 60_000).toISOString();
      current.used += 1;
      current.left -= 1;
      out.push({
        date: day,
        time,
        startAt,
        endAt,
        lineId: current.line.id,
        treatmentTypeId: current.line.treatmentTypeId,
        dueCents: current.line.agreedPriceCents,
        sessionNumber: current.used,
      });
    }
    day = addDays(day, 1);
  }
  return out;
}

/** Data dell'ultima seduta se si generasse tutto il percorso (fine prevista, RF-PIA-01 CA2). */
export function expectedEndOn(input: Omit<GenerateInput, 'limit'>): LocalDate | null {
  const sessions = generatePlanSessions(input);
  return sessions.at(-1)?.date ?? null;
}

export type PlanPaymentMode = 'per_session' | 'upfront' | 'installments';

export interface PlanLineInput {
  treatmentTypeId: string;
  sessionsCount: number;
  agreedPriceCents: Cents;
  durationMin: number;
}

export interface PlanInput {
  title: string;
  startOn: LocalDate;
  weeklyFrequency: number;
  paymentMode: PlanPaymentMode;
  notes?: string | null;
  lines: PlanLineInput[];
  /** Solo per la modalità a rate: numero, cadenza e scadenze (somma = totale). */
  installments?: { dueOn: LocalDate; amountCents: Cents }[];
}

export type PlanError =
  | 'title_required'
  | 'title_too_long'
  | 'start_invalid'
  | 'frequency_invalid'
  | 'lines_required'
  | 'line_duplicate'
  | 'sessions_invalid'
  | 'price_invalid'
  | 'duration_invalid'
  | 'installments_count'
  | 'installments_total'
  | 'installments_invalid';

/** Validazione del modulo del percorso (RF-PIA-01, RF-PIA-07 CA1). */
export function validatePlan(input: PlanInput): PlanError[] {
  const errors: PlanError[] = [];
  const title = input.title.trim();
  if (!title) errors.push('title_required');
  if (title.length > 80) errors.push('title_too_long');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startOn) || Number.isNaN(Date.parse(input.startOn)))
    errors.push('start_invalid');
  if (
    !Number.isInteger(input.weeklyFrequency) ||
    input.weeklyFrequency < 1 ||
    input.weeklyFrequency > 7
  )
    errors.push('frequency_invalid');
  if (input.lines.length === 0) errors.push('lines_required');
  const ids = input.lines.map((l) => l.treatmentTypeId);
  if (new Set(ids).size !== ids.length) errors.push('line_duplicate');
  if (
    input.lines.some(
      (l) => !Number.isInteger(l.sessionsCount) || l.sessionsCount < 1 || l.sessionsCount > 200,
    )
  )
    errors.push('sessions_invalid');
  if (input.lines.some((l) => !Number.isInteger(l.agreedPriceCents) || l.agreedPriceCents < 0))
    errors.push('price_invalid');
  if (
    input.lines.some(
      (l) => !Number.isInteger(l.durationMin) || l.durationMin < 5 || l.durationMin > 240,
    )
  )
    errors.push('duration_invalid');
  if (input.paymentMode === 'installments') {
    const list = input.installments ?? [];
    if (list.length < 2) errors.push('installments_count');
    else if (
      list.some(
        (i) =>
          !Number.isInteger(i.amountCents) ||
          i.amountCents <= 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(i.dueOn),
      )
    )
      errors.push('installments_invalid');
    else {
      const total = sum(
        input.lines.map((l) => (l.sessionsCount > 0 ? l.sessionsCount * l.agreedPriceCents : 0)),
      );
      if (sum(list.map((i) => i.amountCents)) !== total) errors.push('installments_total');
    }
  }
  return errors;
}

/** Numero della seduta nella sua riga, in ordine di data (RF-PIA-03 CA3): "Seduta 4 di 10". */
export function sessionNumbers(
  items: readonly { itemId: string; lineId: string; startAt: string }[],
): Map<string, number> {
  const out = new Map<string, number>();
  const counters = new Map<string, number>();
  for (const i of [...items].sort((a, b) =>
    a.startAt === b.startAt ? (a.itemId < b.itemId ? -1 : 1) : a.startAt < b.startAt ? -1 : 1,
  )) {
    const n = (counters.get(i.lineId) ?? 0) + 1;
    counters.set(i.lineId, n);
    out.set(i.itemId, n);
  }
  return out;
}
