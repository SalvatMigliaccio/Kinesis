/** Impostazioni chiave → valore JSON (docs/04-modello-dati.md §3.14). */
import { eq } from 'drizzle-orm';

import type { CalendarDisplay } from '../../domain/calendarDisplay';
import type { ClosureSettings } from '../../domain/closures';
import type { PracticeType } from '../../domain/treatments';
import { setting } from '../schema';
import type { DbOrTx } from '../types';

export interface Profile {
  fullName: string;
  studioName: string;
  contact: string;
}

export type PersonTerm = 'patients' | 'clients' | 'assisted';

/** Chiavi note e tipo del loro valore. */
export interface SettingValues {
  practice_type: PracticeType;
  person_term: PersonTerm;
  profile: Profile;
  onboarding_done: boolean;
  calendar_view: 'day' | 'week' | 'month';
  calendar_display: Partial<CalendarDisplay>;
  closures: Partial<ClosureSettings>;
}

export type SettingKey = keyof SettingValues;

export function getSetting<K extends SettingKey>(db: DbOrTx, key: K): SettingValues[K] | null {
  const row = db.select().from(setting).where(eq(setting.key, key)).get();
  if (!row) return null;
  try {
    return JSON.parse(row.value) as SettingValues[K];
  } catch {
    return null;
  }
}

export function setSetting<K extends SettingKey>(
  db: DbOrTx,
  key: K,
  value: SettingValues[K],
  nowIso: string,
): void {
  const json = JSON.stringify(value);
  db.insert(setting)
    .values({ key, value: json, updatedAt: nowIso })
    .onConflictDoUpdate({ target: setting.key, set: { value: json, updatedAt: nowIso } })
    .run();
}
