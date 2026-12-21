/**
 * Promemoria WhatsApp (RF-PRO-01…03): testo precompilato e link `wa.me`. L'app non invia nulla
 * da sola: apre WhatsApp e l'utente preme "Invia".
 */
import { instantToLocalDate, instantToLocalTime, isoWeekday, type LocalDate } from './time';

const WEEKDAYS = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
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

/** "martedì 25 novembre" per una data locale. */
export function longItalianDate(date: LocalDate): string {
  const [, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${WEEKDAYS[isoWeekday(date) - 1]} ${d} ${MONTHS[m - 1]}`;
}

/** Testo di default (D-09b). */
export function reminderText(firstName: string, startAt: string): string {
  const date = instantToLocalDate(startAt);
  return `Buongiorno ${firstName.trim()}, le ricordo l'appuntamento di ${longItalianDate(
    date,
  )} alle ${instantToLocalTime(startAt)}. Se non riesce a venire mi avvisi, grazie! A presto.`;
}

/** Link che apre la chat con il testo già scritto; `null` se manca il numero. */
export function whatsappLink(phoneE164: string | null | undefined, text?: string): string | null {
  const digits = phoneE164?.replace(/\D/g, '');
  if (!digits) return null;
  return text
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/${digits}`;
}

/**
 * Giorno dei promemoria (RF-PRO-03): domani, oppure il primo giorno successivo mostrato nel
 * calendario (es. dal venerdì il lunedì, se sabato e domenica sono nascosti).
 */
export function reminderDays(
  today: LocalDate,
  hiddenWeekdays: readonly number[],
  addDays: (d: LocalDate, n: number) => LocalDate,
): LocalDate[] {
  const tomorrow = addDays(today, 1);
  const isHidden = (d: LocalDate) => hiddenWeekdays.includes(isoWeekday(d) % 7);
  if (!isHidden(tomorrow)) {
    // Domani si lavora; se dopodomani è nascosto, si propone anche il primo giorno mostrato dopo.
    const after = addDays(tomorrow, 1);
    if (!isHidden(after)) return [tomorrow];
    for (let k = 2; k <= 7; k++) {
      const d = addDays(tomorrow, k);
      if (!isHidden(d)) return [tomorrow, d];
    }
    return [tomorrow];
  }
  for (let k = 1; k <= 7; k++) {
    const d = addDays(tomorrow, k);
    if (!isHidden(d)) return [d];
  }
  return [tomorrow];
}
