/**
 * Dipendenze comuni dei casi d'uso: database, orologio e generatore di id.
 * Nei test si passano versioni controllate (database in memoria, orologio fisso).
 */
import type { Db } from '../data/types';
import { uuidv7 } from '../domain/ids';

export interface AppContext {
  db: Db;
  now: () => Date;
  newId: () => string;
}

export function makeIdGenerator(now: () => Date, random: (n: number) => Uint8Array): () => string {
  return () => uuidv7(now().getTime(), random(10));
}

/** Tabelle modificate da un caso d'uso, per aggiornare le schermate che le leggono. */
export type TableName =
  | 'patient'
  | 'treatment_type'
  | 'setting'
  | 'appointment'
  | 'backup_log'
  | 'payment'
  | 'calendar_closure'
  | 'treatment_plan'
  | 'document'
  /** Non è una tabella: l'archivio cifrato dei convenzionati, fuori dal database. */
  | 'external_appointment';
