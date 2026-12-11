/** Profilo del professionista, tipo di studio e primo avvio guidato (RF-IMP-09, RF-IMP-10, RF-ACC-01). */
import {
  getSetting,
  setSetting,
  type PersonTerm,
  type Profile,
} from '../data/repositories/settings';
import {
  normalizeCalendarDisplay,
  validateCalendarDisplay,
  type CalendarDisplay,
  type CalendarDisplayError,
} from '../domain/calendarDisplay';
import type { AppContext } from './context';

export const EMPTY_PROFILE: Profile = { fullName: '', studioName: '', contact: '' };

export function getProfile(ctx: AppContext): Profile {
  return { ...EMPTY_PROFILE, ...(getSetting(ctx.db, 'profile') ?? {}) };
}

export type ProfileError = 'full_name_required' | 'too_long';

export function saveProfile(
  ctx: AppContext,
  profile: Profile,
): { ok: true } | { ok: false; errors: ProfileError[] } {
  const clean: Profile = {
    fullName: profile.fullName.trim(),
    studioName: profile.studioName.trim(),
    contact: profile.contact.trim(),
  };
  const errors: ProfileError[] = [];
  if (!clean.fullName) errors.push('full_name_required');
  if (Object.values(clean).some((v) => v.length > 120)) errors.push('too_long');
  if (errors.length) return { ok: false, errors };
  setSetting(ctx.db, 'profile', clean, ctx.now().toISOString());
  return { ok: true };
}

export function getPersonTerm(ctx: AppContext): PersonTerm {
  return getSetting(ctx.db, 'person_term') ?? 'patients';
}

export function savePersonTerm(ctx: AppContext, term: PersonTerm): void {
  setSetting(ctx.db, 'person_term', term, ctx.now().toISOString());
}

export function isOnboardingDone(ctx: AppContext): boolean {
  return getSetting(ctx.db, 'onboarding_done') === true;
}

export function completeOnboarding(ctx: AppContext): void {
  setSetting(ctx.db, 'onboarding_done', true, ctx.now().toISOString());
}

export type CalendarView = 'day' | 'week' | 'month';

/** Vista del calendario ricordata tra una sessione e l'altra (RF-CAL-04 CA3). */
export function getCalendarView(ctx: AppContext): CalendarView {
  return getSetting(ctx.db, 'calendar_view') ?? 'week';
}

export function saveCalendarView(ctx: AppContext, view: CalendarView): void {
  setSetting(ctx.db, 'calendar_view', view, ctx.now().toISOString());
}

/** Visualizzazione del calendario e durata della griglia (RF-IMP-01, RF-IMP-02). */
export function getCalendarDisplay(ctx: AppContext): CalendarDisplay {
  return normalizeCalendarDisplay(getSetting(ctx.db, 'calendar_display'));
}

export function saveCalendarDisplay(
  ctx: AppContext,
  display: CalendarDisplay,
): { ok: true } | { ok: false; errors: CalendarDisplayError[] } {
  const errors = validateCalendarDisplay(display);
  if (errors.length) return { ok: false, errors };
  const clean = { ...display, hiddenDays: [...new Set(display.hiddenDays)].sort() };
  setSetting(ctx.db, 'calendar_display', clean, ctx.now().toISOString());
  return { ok: true };
}
