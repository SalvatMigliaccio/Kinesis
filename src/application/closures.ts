/**
 * Chiusure dello studio (RF-IMP-03, C-14): settimanali, festivi nazionali e periodi.
 * Promemoria visivo a discrezione del professionista: non bloccano gli appuntamenti.
 */
import {
  closurePeriodsBetween,
  deleteClosurePeriod,
  insertClosurePeriod,
  listClosurePeriods,
  type ClosureRow,
} from '../data/repositories/closures';
import { getSetting, setSetting } from '../data/repositories/settings';
import {
  closureFor,
  normalizeClosureSettings,
  validateClosurePeriod,
  type ClosurePeriodError,
  type ClosureReason,
  type ClosureSettings,
} from '../domain/closures';
import { addDays, type LocalDate } from '../domain/time';
import type { AppContext } from './context';

export function getClosureSettings(ctx: AppContext): ClosureSettings {
  return normalizeClosureSettings(getSetting(ctx.db, 'closures'));
}

export function saveClosureSettings(ctx: AppContext, settings: ClosureSettings): ClosureSettings {
  const clean = normalizeClosureSettings(settings);
  setSetting(ctx.db, 'closures', clean, ctx.now().toISOString());
  return clean;
}

export function listPeriods(ctx: AppContext): ClosureRow[] {
  return listClosurePeriods(ctx.db);
}

export function addClosurePeriod(
  ctx: AppContext,
  input: { startOn: LocalDate; endOn: LocalDate; label: string | null },
): { ok: true; id: string } | { ok: false; errors: ClosurePeriodError[] } {
  const label = input.label?.trim() || null;
  const errors = validateClosurePeriod({ ...input, label });
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  insertClosurePeriod(ctx.db, {
    id,
    startOn: input.startOn,
    endOn: input.endOn,
    label,
    createdAt: now,
    updatedAt: now,
  });
  return { ok: true, id };
}

export function removeClosurePeriod(ctx: AppContext, id: string): void {
  deleteClosurePeriod(ctx.db, id);
}

/** Motivo di chiusura per ogni giorno chiuso dell'intervallo (estremi compresi). */
export function closuresBetween(
  ctx: AppContext,
  fromDate: LocalDate,
  toDate: LocalDate,
): Map<LocalDate, ClosureReason> {
  const settings = getClosureSettings(ctx);
  const periods = closurePeriodsBetween(ctx.db, fromDate, toDate);
  const out = new Map<LocalDate, ClosureReason>();
  for (let d = fromDate; d <= toDate; d = addDays(d, 1)) {
    const reason = closureFor(d, settings, periods);
    if (reason) out.set(d, reason);
  }
  return out;
}

export function closureOn(ctx: AppContext, date: LocalDate): ClosureReason | null {
  return closuresBetween(ctx, date, date).get(date) ?? null;
}
