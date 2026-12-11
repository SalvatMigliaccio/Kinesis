/** Visualizzazione del calendario (RF-IMP-01) e durata della griglia (RF-IMP-02). */

/** Valori ammessi per la durata delle righe (RF-IMP-02). */
export const GRID_STEPS = [15, 20, 30, 45, 60] as const;
export type GridStep = (typeof GRID_STEPS)[number];

export interface CalendarDisplay {
  /** Ora di inizio della fascia evidenziata (0–23). */
  startHour: number;
  /** Ora di fine della fascia evidenziata (1–24), sempre dopo l'inizio. */
  endHour: number;
  /** Giorni nascosti nella vista settimana: 0 = domenica … 6 = sabato. */
  hiddenDays: number[];
  gridStep: GridStep;
}

/** Default: 07:00–21:00, da lunedì a sabato, righe da 30 minuti (⚠️ A-20, A-28). */
export const DEFAULT_CALENDAR_DISPLAY: CalendarDisplay = {
  startHour: 7,
  endHour: 21,
  hiddenDays: [0],
  gridStep: 30,
};

export type CalendarDisplayError = 'hours_invalid' | 'no_days' | 'step_invalid';

export function validateCalendarDisplay(d: CalendarDisplay): CalendarDisplayError[] {
  const errors: CalendarDisplayError[] = [];
  const hourOk = (h: number, min: number, max: number) =>
    Number.isInteger(h) && h >= min && h <= max;
  if (!hourOk(d.startHour, 0, 23) || !hourOk(d.endHour, 1, 24) || d.endHour <= d.startHour)
    errors.push('hours_invalid');
  const hidden = new Set(d.hiddenDays.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6));
  if (hidden.size >= 7) errors.push('no_days');
  if (!(GRID_STEPS as readonly number[]).includes(d.gridStep)) errors.push('step_invalid');
  return errors;
}

/** Completa un valore salvato (anche parziale o vecchio) con i default. */
export function normalizeCalendarDisplay(saved: Partial<CalendarDisplay> | null): CalendarDisplay {
  const merged = { ...DEFAULT_CALENDAR_DISPLAY, ...(saved ?? {}) };
  return validateCalendarDisplay(merged).length ? DEFAULT_CALENDAR_DISPLAY : merged;
}

/** Suddivisioni dell'ora disegnate nella griglia: 30 min → 2 righe per ora; 45 min → 1. */
export function timeslotsFor(step: GridStep): number {
  return 60 % step === 0 ? 60 / step : 1;
}

/** Ordine dei giorni da lunedì, con l'etichetta breve italiana. */
export const WEEKDAYS_FROM_MONDAY: readonly { day: number; label: string }[] = [
  { day: 1, label: 'lun' },
  { day: 2, label: 'mar' },
  { day: 3, label: 'mer' },
  { day: 4, label: 'gio' },
  { day: 5, label: 'ven' },
  { day: 6, label: 'sab' },
  { day: 0, label: 'dom' },
];
