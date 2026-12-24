/**
 * Contesto dei casi d'uso nell'app e segnalazione delle tabelle modificate.
 * Le schermate rileggono i dati quando cambia la "versione" delle tabelle che usano.
 */
import { createStore } from 'zustand/vanilla';

import { secureRandomBytes } from '../infra/platform/random';
import { makeIdGenerator, type AppContext, type TableName } from './context';
import type { ExternalStore } from './externalStore';
import { requireDatabase, requireExternalStore } from './session';

const now = () => new Date();
const newId = makeIdGenerator(now, secureRandomBytes);

export function appContext(): AppContext {
  return { db: requireDatabase().db, now, newId };
}

/** Archivio cifrato dei convenzionati (fuori dal database). */
export function externalStore(): ExternalStore {
  return requireExternalStore();
}

export type DataVersions = Record<TableName, number>;

export const dataVersionStore = createStore<DataVersions>(() => ({
  patient: 0,
  treatment_type: 0,
  setting: 0,
  appointment: 0,
  backup_log: 0,
  payment: 0,
  calendar_closure: 0,
  treatment_plan: 0,
  document: 0,
  external_appointment: 0,
}));

export function notifyChanged(...tables: TableName[]): void {
  dataVersionStore.setState((v) => {
    const next = { ...v };
    for (const t of tables) next[t] = v[t] + 1;
    return next;
  });
}

/** Dopo un ripristino cambia tutto. */
export function notifyAllChanged(): void {
  notifyChanged(...(Object.keys(dataVersionStore.getState()) as TableName[]));
}

/** Esegue un caso d'uso e segnala le tabelle che può aver modificato. */
export function runCommand<T>(tables: TableName[], fn: (ctx: AppContext) => T): T {
  const result = fn(appContext());
  notifyChanged(...tables);
  return result;
}
