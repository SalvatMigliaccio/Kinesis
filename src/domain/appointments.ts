/**
 * Regole degli appuntamenti (RF-CAL-05, RF-CAL-08, RF-CAL-09, RF-CAL-11, RF-CAL-14, RF-CAL-17).
 * Funzioni pure: niente database, niente orologio implicito.
 */
import { sum, type Cents } from './money';

export type AppointmentStatus = 'scheduled' | 'done';

/** Scelte rapide della durata (RF-CAL-05). */
export const QUICK_DURATIONS = [30, 45, 60, 90] as const;

/** Durata massima ammessa: oltre è quasi sicuramente un errore di battitura. */
export const MAX_DURATION_MIN = 8 * 60;

export interface AppointmentItemInput {
  treatmentTypeId: string;
  dueCents: Cents;
  /** Riga del percorso a cui conta la seduta (RF-PIA-03), se c'è. */
  planLineId?: string | null;
}

export interface AppointmentInput {
  patientId: string;
  startAt: string;
  durationMin: number;
  items: AppointmentItemInput[];
  notes?: string | null;
}

export type AppointmentError =
  | 'patient_required'
  | 'items_required'
  | 'duration_invalid'
  | 'price_invalid'
  | 'start_invalid'
  | 'notes_too_long'
  | 'plan_line_invalid';

export function validateAppointment(input: AppointmentInput): AppointmentError[] {
  const errors: AppointmentError[] = [];
  if (!input.patientId) errors.push('patient_required');
  if (input.items.length === 0) errors.push('items_required');
  if (
    !Number.isInteger(input.durationMin) ||
    input.durationMin < 5 ||
    input.durationMin > MAX_DURATION_MIN
  )
    errors.push('duration_invalid');
  if (input.items.some((i) => !Number.isInteger(i.dueCents) || i.dueCents < 0))
    errors.push('price_invalid');
  if (Number.isNaN(Date.parse(input.startAt))) errors.push('start_invalid');
  if ((input.notes ?? '').length > 500) errors.push('notes_too_long');
  return errors;
}

/** Fine dell'appuntamento dall'inizio e dalla durata, come istante ISO. */
export function endFromDuration(startAt: string, durationMin: number): string {
  return new Date(Date.parse(startAt) + durationMin * 60_000).toISOString();
}

export function durationMinutes(startAt: string, endAt: string): number {
  return Math.round((Date.parse(endAt) - Date.parse(startAt)) / 60_000);
}

/** Prezzo della seduta: somma delle voci (RF-CAL-17 CA1). */
export function appointmentTotal(items: readonly { dueCents: Cents }[]): Cents {
  return sum(items.map((i) => i.dueCents));
}

/** Un appuntamento passato ancora Programmato va aggiornato (RF-CAL-11 CA3). */
export function needsUpdate(status: AppointmentStatus, endAt: string, now: Date): boolean {
  return status === 'scheduled' && Date.parse(endAt) <= now.getTime();
}

/** Gli appuntamenti svolti non si trascinano (RF-CAL-09 CA5). */
export function canDrag(status: AppointmentStatus): boolean {
  return status === 'scheduled';
}

/** Appuntamenti da segnare svolti in blocco: programmati e già terminati (RF-CAL-14). */
export function pastScheduled<T extends { status: AppointmentStatus; endAt: string }>(
  appointments: readonly T[],
  now: Date,
): T[] {
  return appointments.filter((a) => needsUpdate(a.status, a.endAt, now));
}

/** Arrotonda in avanti al prossimo multiplo di `stepMin` (proposta per "Nuovo appuntamento"). */
export function roundUpToStep(date: Date, stepMin: number): Date {
  const step = stepMin * 60_000;
  return new Date(Math.ceil(date.getTime() / step) * step);
}

/** Etichetta breve del paziente nel blocco del calendario: "Rossi M.". */
export function shortPatientLabel(lastName: string, firstName: string): string {
  const initial = firstName.trim().charAt(0);
  return initial ? `${lastName} ${initial.toUpperCase()}.` : lastName;
}

/** "HH:MM" valido a 24 ore. */
export function parseTime(input: string): string | undefined {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(input.trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Arrotonda all'indietro al multiplo di `stepMin`: il punto toccato aggancia la griglia. */
export function floorToStep(date: Date, stepMin: number): Date {
  const step = stepMin * 60_000;
  return new Date(Math.floor(date.getTime() / step) * step);
}
