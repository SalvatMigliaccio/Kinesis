/**
 * Chiusure dello studio (RF-IMP-03, C-14): giorni della settimana, festivi nazionali e periodi
 * (ferie, santo patrono). Sono un **promemoria visivo** a discrezione del professionista: non
 * impediscono di fissare appuntamenti (D-01). Funzioni pure su date locali `AAAA-MM-GG`.
 */
import { addDays, isoWeekday, type LocalDate } from './time';

export type HolidayId =
  | 'capodanno'
  | 'epifania'
  | 'pasqua'
  | 'pasquetta'
  | 'liberazione'
  | 'lavoro'
  | 'repubblica'
  | 'ferragosto'
  | 'ognissanti'
  | 'immacolata'
  | 'natale'
  | 'santo_stefano';

export const HOLIDAYS: readonly { id: HolidayId; label: string; fixed?: string }[] = [
  { id: 'capodanno', label: 'Capodanno', fixed: '01-01' },
  { id: 'epifania', label: 'Epifania', fixed: '01-06' },
  { id: 'pasqua', label: 'Pasqua' },
  { id: 'pasquetta', label: 'Lunedì dell’Angelo (Pasquetta)' },
  { id: 'liberazione', label: 'Festa della Liberazione', fixed: '04-25' },
  { id: 'lavoro', label: 'Festa del Lavoro', fixed: '05-01' },
  { id: 'repubblica', label: 'Festa della Repubblica', fixed: '06-02' },
  { id: 'ferragosto', label: 'Ferragosto', fixed: '08-15' },
  { id: 'ognissanti', label: 'Ognissanti', fixed: '11-01' },
  { id: 'immacolata', label: 'Immacolata Concezione', fixed: '12-08' },
  { id: 'natale', label: 'Natale', fixed: '12-25' },
  { id: 'santo_stefano', label: 'Santo Stefano', fixed: '12-26' },
];

/** Domenica di Pasqua (calendario gregoriano, algoritmo di Meeus/Jones/Butcher). */
export function easterSunday(year: number): LocalDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Data del festivo nell'anno indicato. */
export function holidayDate(id: HolidayId, year: number): LocalDate {
  if (id === 'pasqua') return easterSunday(year);
  if (id === 'pasquetta') return addDays(easterSunday(year), 1);
  const fixed = HOLIDAYS.find((h) => h.id === id)!.fixed!;
  return `${year}-${fixed}`;
}

export interface ClosureSettings {
  /** Giorni di chiusura settimanale: 0 = domenica … 6 = sabato. */
  weeklyClosedDays: number[];
  /** Festivi nazionali considerati di chiusura (il professionista può toglierne). */
  holidays: HolidayId[];
}

/** Default: nessuna chiusura settimanale, tutti i festivi nazionali attivi. */
export const DEFAULT_CLOSURE_SETTINGS: ClosureSettings = {
  weeklyClosedDays: [],
  holidays: HOLIDAYS.map((h) => h.id),
};

export function normalizeClosureSettings(saved: Partial<ClosureSettings> | null): ClosureSettings {
  const known = new Set<string>(HOLIDAYS.map((h) => h.id));
  return {
    weeklyClosedDays: [
      ...new Set(
        (saved?.weeklyClosedDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      ),
    ].sort(),
    holidays: saved?.holidays
      ? HOLIDAYS.map((h) => h.id).filter((id) => saved.holidays!.includes(id) && known.has(id))
      : DEFAULT_CLOSURE_SETTINGS.holidays,
  };
}

/** Periodo di chiusura libero (ferie, santo patrono…), estremi compresi. */
export interface ClosurePeriod {
  id: string;
  startOn: LocalDate;
  endOn: LocalDate;
  label: string | null;
}

export type ClosurePeriodError =
  'dates_invalid' | 'end_before_start' | 'too_long' | 'label_too_long';

export function validateClosurePeriod(p: Omit<ClosurePeriod, 'id'>): ClosurePeriodError[] {
  const errors: ClosurePeriodError[] = [];
  const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  if (!valid(p.startOn) || !valid(p.endOn)) errors.push('dates_invalid');
  else if (p.endOn < p.startOn) errors.push('end_before_start');
  else if ((Date.parse(p.endOn) - Date.parse(p.startOn)) / 86_400_000 > 366)
    errors.push('too_long');
  if ((p.label ?? '').length > 60) errors.push('label_too_long');
  return errors;
}

export type ClosureReason =
  | { kind: 'period'; label: string }
  | { kind: 'holiday'; label: string }
  | { kind: 'weekly'; label: string };

const WEEKDAY_NAME = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/**
 * Motivo di chiusura del giorno, se c'è. Precedenza: periodo (ha un'etichetta scelta), poi
 * festivo, poi chiusura settimanale.
 */
export function closureFor(
  date: LocalDate,
  settings: ClosureSettings,
  periods: readonly ClosurePeriod[],
): ClosureReason | null {
  const period = periods.find((p) => p.startOn <= date && date <= p.endOn);
  if (period) return { kind: 'period', label: period.label?.trim() || 'Chiusura' };
  const year = Number(date.slice(0, 4));
  const holiday = HOLIDAYS.find(
    (h) => settings.holidays.includes(h.id) && holidayDate(h.id, year) === date,
  );
  if (holiday) return { kind: 'holiday', label: holiday.label };
  const weekday = isoWeekday(date) % 7; // 0 = domenica
  if (settings.weeklyClosedDays.includes(weekday))
    return { kind: 'weekly', label: `Chiusura settimanale (${WEEKDAY_NAME[weekday]})` };
  return null;
}
