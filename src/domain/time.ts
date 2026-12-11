/**
 * Date, ore e periodi con il fuso Europe/Rome (RNF-INT-06).
 * Gli istanti si salvano in UTC (ISO 8601), le date di calendario come `AAAA-MM-GG` locali.
 * Settimana da lunedì; trimestri T1 gen–mar, T2 apr–giu, T3 lug–set, T4 ott–dic.
 */
import { TZDate } from '@date-fns/tz';

export const TIME_ZONE = 'Europe/Rome';

/** Data di calendario locale, `AAAA-MM-GG`. */
export type LocalDate = string;
/** Ora locale, `HH:mm`. */
export type LocalTime = string;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseLocalDate(d: LocalDate): [number, number, number] {
  const m = DATE_RE.exec(d);
  if (!m) throw new Error(`Data non valida: ${d}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Istante (ISO UTC) corrispondente a data e ora locali di Europe/Rome. */
export function localToInstant(date: LocalDate, time: LocalTime = '00:00'): string {
  const [y, mo, d] = parseLocalDate(date);
  const t = TIME_RE.exec(time);
  if (!t) throw new Error(`Ora non valida: ${time}`);
  return new Date(
    new TZDate(y, mo - 1, d, Number(t[1]), Number(t[2]), 0, TIME_ZONE).getTime(),
  ).toISOString();
}

/** Data locale (Europe/Rome) di un istante. */
export function instantToLocalDate(instant: string | Date): LocalDate {
  const z = new TZDate(new Date(instant).getTime(), TIME_ZONE);
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}`;
}

/** Ora locale (Europe/Rome) di un istante. */
export function instantToLocalTime(instant: string | Date): LocalTime {
  const z = new TZDate(new Date(instant).getTime(), TIME_ZONE);
  return `${pad(z.getHours())}:${pad(z.getMinutes())}`;
}

/** Somma giorni di calendario a una data locale (indipendente dall'ora legale). */
export function addDays(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = parseLocalDate(date);
  const u = new Date(Date.UTC(y, m - 1, d + days));
  return `${u.getUTCFullYear()}-${pad(u.getUTCMonth() + 1)}-${pad(u.getUTCDate())}`;
}

/** Giorno della settimana ISO: 1 = lunedì … 7 = domenica. */
export function isoWeekday(date: LocalDate): number {
  const [y, m, d] = parseLocalDate(date);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type PeriodKind = 'week' | 'month' | 'quarter' | 'year';

export interface Period {
  kind: PeriodKind;
  /** Primo giorno compreso. */
  startOn: LocalDate;
  /** Giorno successivo all'ultimo (intervallo semiaperto). */
  endOn: LocalDate;
  /** Istanti UTC dei confini locali, per le query su `start_at`. */
  startAt: string;
  endAt: string;
  /** Etichetta in italiano, es. "T4 2026 · ott – dic". */
  label: string;
  /** Chiave stabile per nomi di file e cache, es. `2026-T4`, `2026-11`, `2026-W49`, `2026`. */
  key: string;
}

const MONTHS = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

export function quarterOfMonth(month1to12: number): 1 | 2 | 3 | 4 {
  return (Math.floor((month1to12 - 1) / 3) + 1) as 1 | 2 | 3 | 4;
}

function isoWeekNumber(monday: LocalDate): { year: number; week: number } {
  // Il giovedì della settimana decide l'anno ISO.
  const thursday = addDays(monday, 3);
  const [y] = parseLocalDate(thursday);
  const jan4 = `${y}-01-04`;
  const firstMonday = addDays(jan4, 1 - isoWeekday(jan4));
  const diff = Math.round((Date.parse(monday) - Date.parse(firstMonday)) / 86_400_000);
  return { year: y, week: Math.floor(diff / 7) + 1 };
}

function build(
  kind: PeriodKind,
  startOn: LocalDate,
  endOn: LocalDate,
  label: string,
  key: string,
): Period {
  return {
    kind,
    startOn,
    endOn,
    startAt: localToInstant(startOn),
    endAt: localToInstant(endOn),
    label,
    key,
  };
}

/** Periodo di tipo `kind` che contiene la data locale `date`. */
export function periodContaining(kind: PeriodKind, date: LocalDate): Period {
  const [y, m] = parseLocalDate(date);
  switch (kind) {
    case 'week': {
      const start = addDays(date, 1 - isoWeekday(date));
      const end = addDays(start, 7);
      const last = addDays(end, -1);
      const [, sm, sd] = parseLocalDate(start);
      const [ly, lm, ld] = parseLocalDate(last);
      const { year, week } = isoWeekNumber(start);
      const label =
        sm === lm
          ? `${sd} – ${ld} ${MONTHS_SHORT[lm - 1]} ${ly}`
          : `${sd} ${MONTHS_SHORT[sm - 1]} – ${ld} ${MONTHS_SHORT[lm - 1]} ${ly}`;
      return build('week', start, end, label, `${year}-W${pad(week)}`);
    }
    case 'month': {
      const start = `${y}-${pad(m)}-01`;
      const end = m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
      return build('month', start, end, `${MONTHS[m - 1]} ${y}`, `${y}-${pad(m)}`);
    }
    case 'quarter': {
      const q = quarterOfMonth(m);
      const firstMonth = (q - 1) * 3 + 1;
      const start = `${y}-${pad(firstMonth)}-01`;
      const end = q === 4 ? `${y + 1}-01-01` : `${y}-${pad(firstMonth + 3)}-01`;
      const label = `T${q} ${y} · ${MONTHS_SHORT[firstMonth - 1]} – ${MONTHS_SHORT[firstMonth + 1]}`;
      return build('quarter', start, end, label, `${y}-T${q}`);
    }
    case 'year':
      return build('year', `${y}-01-01`, `${y + 1}-01-01`, String(y), String(y));
  }
}

/** Periodo precedente (`step = -1`) o successivo (`step = 1`) dello stesso tipo. */
export function shiftPeriod(period: Period, step: number): Period {
  if (step === 0) return period;
  const anchor = step > 0 ? period.endOn : addDays(period.startOn, -1);
  const next = periodContaining(period.kind, anchor);
  return Math.abs(step) === 1 ? next : shiftPeriod(next, step - Math.sign(step));
}

/** Stesso periodo dell'anno precedente (per i confronti di RF-REP-02/10). */
export function samePeriodLastYear(period: Period): Period {
  const [y, m, d] = parseLocalDate(period.startOn);
  return periodContaining(period.kind, `${y - 1}-${pad(m)}-${pad(Math.min(d, 28))}`);
}

export function isInPeriod(date: LocalDate, period: Period): boolean {
  return date >= period.startOn && date < period.endOn;
}

/** `2026-11-03` → `3 nov 2026` (formato breve italiano dei mockup). */
export function formatLocalDateShort(date: LocalDate): string {
  const [y, m, d] = parseLocalDate(date);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

/** `2026-11-03` → `03/11/2026` (campi data dell'interfaccia, RNF-USA-05). */
export function formatItalianDate(date: LocalDate | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = parseLocalDate(date);
  return `${pad(d)}/${pad(m)}/${y}`;
}

/**
 * Interpreta una data scritta come `gg/mm/aaaa` (accetta anche `-` o `.` e giorno/mese a una cifra).
 * Restituisce `AAAA-MM-GG`, `null` se vuota, `undefined` se non valida (es. 31/02/2026).
 */
export function parseItalianDate(input: string): LocalDate | null | undefined {
  const s = input.trim();
  if (s === '') return null;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!m) return undefined;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1) return undefined;
  const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (d > lastDay) return undefined;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** Inserisce le barre mentre si scrive: `03112026` → `03/11/2026`. */
export function maskItalianDate(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Giorni da mostrare nel selettore di un mese: settimane intere da lunedì, 6 righe (42 giorni),
 * così l'altezza non cambia da un mese all'altro (RF-CAL-04 CA2).
 */
export function monthGridDays(year: number, month1to12: number): LocalDate[] {
  const first = `${year}-${pad(month1to12)}-01`;
  const start = addDays(first, 1 - isoWeekday(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
