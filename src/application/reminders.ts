/**
 * Promemoria WhatsApp (RF-PRO-01…03). L'app apre WhatsApp con il testo già scritto e ricorda a chi
 * è stato aperto; non può sapere se il messaggio è stato davvero inviato.
 */
import {
  getAppointment,
  listAppointmentsBetween,
  updateAppointmentRow,
  type AppointmentView,
} from '../data/repositories/appointments';
import { reminderDays, reminderText, whatsappLink } from '../domain/reminders';
import { addDays, instantToLocalDate, localToInstant, type LocalDate } from '../domain/time';
import type { AppContext } from './context';
import { getCalendarDisplay } from './settings';

export interface ReminderDay {
  date: LocalDate;
  appointments: (AppointmentView & { link: string | null; text: string })[];
}

/** Appuntamenti programmati di domani (o del prossimo giorno mostrato) con il loro messaggio. */
export function upcomingReminders(ctx: AppContext): ReminderDay[] {
  const today = instantToLocalDate(ctx.now());
  const days = reminderDays(today, getCalendarDisplay(ctx).hiddenDays, addDays);
  return days.map((date) => ({
    date,
    appointments: listAppointmentsBetween(
      ctx.db,
      localToInstant(date),
      localToInstant(addDays(date, 1)),
    )
      .filter((a) => a.status === 'scheduled' && instantToLocalDate(a.startAt) === date)
      .map((a) => {
        const text = reminderText(a.firstName, a.startAt);
        return { ...a, text, link: whatsappLink(a.phoneE164, text) };
      }),
  }));
}

/** Segna che il promemoria è stato aperto in WhatsApp (spunta nell'elenco). */
export function markReminderOpened(ctx: AppContext, appointmentId: string): boolean {
  if (!getAppointment(ctx.db, appointmentId)) return false;
  const now = ctx.now().toISOString();
  updateAppointmentRow(ctx.db, appointmentId, { reminderOpenedAt: now, updatedAt: now });
  return true;
}
