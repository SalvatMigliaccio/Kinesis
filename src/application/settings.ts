/** Profilo del professionista, tipo di studio e primo avvio guidato (RF-IMP-09, RF-IMP-10, RF-ACC-01). */
import {
  getSetting,
  setSetting,
  type PersonTerm,
  type Profile,
} from '../data/repositories/settings';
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
