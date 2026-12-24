/**
 * Appuntamenti esterni / convenzionati: promemoria di sedute gestite in un altro gestionale.
 * Funzioni pure: niente database, niente orologio implicito. Orari locali Europe/Rome, come i
 * percorsi: una seduta alle 18:00 resta alle 18:00 anche dopo il cambio dell'ora legale.
 */
import { MAX_DURATION_MIN } from './appointments';
import { addDays, isoWeekday, localToInstant, type LocalDate, type LocalTime } from './time';

/** Nota breve: bastano le iniziali, non si salvano nomi completi. */
export const EXTERNAL_NOTE_MAX = 40;
/** Sedute massime di un ciclo: oltre è quasi sicuramente un errore di battitura. */
export const MAX_CYCLE_SESSIONS = 60;
const MAX_DAYS_SCANNED = 3 * 366;

/** Appuntamento esterno salvato (nel file cifrato, mai nel database). */
export interface ExternalAppointment {
  id: string;
  startAt: string;
  endAt: string;
  /** Nota breve, solo iniziali (es. "M.R."). */
  note: string | null;
  /** Ciclo: id condiviso dalle sedute, numero e totale fissati alla creazione. */
  cycleId: string | null;
  sessionNumber: number | null;
  sessionTotal: number | null;
}

/** Esterni che toccano l'intervallo [fromIso, toIso). */
export function externalBetween<T extends { startAt: string; endAt: string }>(
  items: readonly T[],
  fromIso: string,
  toIso: string,
): T[] {
  return items.filter((a) => a.startAt < toIso && a.endAt > fromIso);
}

export interface ExternalInput {
  startAt: string;
  durationMin: number;
  note?: string | null;
}

export interface ExternalCycleInput {
  /** Data della prima seduta possibile. */
  fromOn: LocalDate;
  /** Giorni ISO: 1 = lunedì … 7 = domenica. */
  weekdays: readonly number[];
  time: LocalTime;
  durationMin: number;
  sessions: number;
  note?: string | null;
}

export type ExternalError =
  'start_invalid' | 'duration_invalid' | 'note_too_long' | 'sessions_invalid' | 'weekdays_required';

function durationOk(min: number): boolean {
  return Number.isInteger(min) && min >= 5 && min <= MAX_DURATION_MIN;
}

/** Nota ripulita: vuota diventa null. */
export function cleanNote(note: string | null | undefined): string | null {
  const t = (note ?? '').trim();
  return t ? t : null;
}

export function validateExternal(input: ExternalInput): ExternalError[] {
  const errors: ExternalError[] = [];
  if (Number.isNaN(Date.parse(input.startAt))) errors.push('start_invalid');
  if (!durationOk(input.durationMin)) errors.push('duration_invalid');
  if ((cleanNote(input.note) ?? '').length > EXTERNAL_NOTE_MAX) errors.push('note_too_long');
  return errors;
}

export function validateExternalCycle(input: ExternalCycleInput): ExternalError[] {
  const errors: ExternalError[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fromOn) || !/^\d{2}:\d{2}$/.test(input.time))
    errors.push('start_invalid');
  if (!durationOk(input.durationMin)) errors.push('duration_invalid');
  if (
    !Number.isInteger(input.sessions) ||
    input.sessions < 1 ||
    input.sessions > MAX_CYCLE_SESSIONS
  )
    errors.push('sessions_invalid');
  if (!input.weekdays.some((d) => Number.isInteger(d) && d >= 1 && d <= 7))
    errors.push('weekdays_required');
  if ((cleanNote(input.note) ?? '').length > EXTERNAL_NOTE_MAX) errors.push('note_too_long');
  return errors;
}

export interface ExternalCycleSession {
  date: LocalDate;
  startAt: string;
  endAt: string;
  sessionNumber: number;
  sessionTotal: number;
}

/**
 * Date del ciclo: dalla data di partenza, nei giorni scelti, alla stessa ora, fino al numero di
 * sedute indicato. Numerate da 1 al totale.
 */
export function generateExternalCycle(input: ExternalCycleInput): ExternalCycleSession[] {
  if (validateExternalCycle(input).length) return [];
  const days = new Set(input.weekdays);
  const out: ExternalCycleSession[] = [];
  let day = input.fromOn;
  for (let scanned = 0; out.length < input.sessions && scanned < MAX_DAYS_SCANNED; scanned++) {
    if (days.has(isoWeekday(day))) {
      const startAt = localToInstant(day, input.time);
      out.push({
        date: day,
        startAt,
        endAt: new Date(Date.parse(startAt) + input.durationMin * 60_000).toISOString(),
        sessionNumber: out.length + 1,
        sessionTotal: input.sessions,
      });
    }
    day = addDays(day, 1);
  }
  return out;
}

/** Terminato quando è passata l'ora di **fine** (non quella di inizio). */
export function isEnded(endAt: string, now: Date): boolean {
  return Date.parse(endAt) <= now.getTime();
}

/** Quanti intervalli dell'elenco si sovrappongono a [startAt, endAt). Solo informativo. */
export function countOverlaps(
  slot: { startAt: string; endAt: string },
  others: readonly { startAt: string; endAt: string }[],
): number {
  return others.filter((o) => o.startAt < slot.endAt && o.endAt > slot.startAt).length;
}
