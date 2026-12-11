/**
 * Apertura della connessione cifrata (docs/09-architettura.md §7.1).
 * Una sola connessione, aperta dopo lo sblocco e chiusa al blocco.
 */
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { deleteDatabaseSync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import migrationsBundle from '../../drizzle/migrations';
import { loadMigrations, type Migration, type SqlExecutor } from './migrator';
import { schema, type Schema } from './schema';

export const DB_NAME = 'kinesis.db';

export type AppDatabase = ExpoSQLiteDatabase<Schema>;

export interface OpenDatabase {
  raw: SQLiteDatabase;
  db: AppDatabase;
  executor: SqlExecutor;
  cipherVersion: string;
}

export const migrations: readonly Migration[] = loadMigrations(migrationsBundle);

export class SqlCipherUnavailableError extends Error {
  constructor() {
    super('SQLCipher non è disponibile in questa build: il database non verrebbe cifrato.');
  }
}

/**
 * Anteprima web di sviluppo: sul web non c'è SQLCipher, quindi il database del browser resta
 * **in chiaro**. Consentito solo con `__DEV__` sul web; su Android/iOS e nelle build di produzione
 * la mancanza di SQLCipher resta un errore bloccante.
 */
export const isWebDevPreview = Platform.OS === 'web' && __DEV__;
export const WEB_PREVIEW_CIPHER_LABEL = 'nessuna (anteprima web, dati NON cifrati)';

function isHexKey(key: string): boolean {
  return /^[0-9a-f]{64}$/.test(key);
}

export function executorFor(raw: SQLiteDatabase): SqlExecutor {
  return {
    exec: (sql) => raw.execSync(sql),
    getUserVersion: () =>
      raw.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0,
    setUserVersion: (v) => raw.execSync(`PRAGMA user_version = ${Math.trunc(v)}`),
    transaction: (fn) => raw.withTransactionSync(fn),
  };
}

/**
 * Apre (o crea) il database cifrato con la chiave a 256 bit in esadecimale.
 * Rifiuta di procedere se la build non contiene SQLCipher: con `PRAGMA key` su SQLite normale
 * il file resterebbe in chiaro senza alcun errore.
 */
export function openEncryptedDatabase(hexKey: string, name = DB_NAME): OpenDatabase {
  if (!isHexKey(hexKey)) throw new Error('Chiave del database non valida');
  const raw = openDatabaseSync(name);
  try {
    const cipher = raw.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version');
    if (cipher == null && !isWebDevPreview) throw new SqlCipherUnavailableError();
    if (cipher != null) {
      raw.execSync(`PRAGMA key = "x'${hexKey}'"`);
      // Verifica la chiave: su un DB esistente con chiave errata questa lettura fallisce.
      raw.getFirstSync('SELECT count(*) AS n FROM sqlite_master');
    }
    raw.execSync('PRAGMA foreign_keys = ON');
    if (!isWebDevPreview) {
      raw.execSync('PRAGMA journal_mode = WAL');
      raw.execSync('PRAGMA synchronous = NORMAL');
      raw.execSync('PRAGMA busy_timeout = 3000');
    }
    return {
      raw,
      db: drizzle(raw, { schema }),
      executor: executorFor(raw),
      cipherVersion: cipher?.cipher_version ?? WEB_PREVIEW_CIPHER_LABEL,
    };
  } catch (error) {
    raw.closeSync();
    throw error;
  }
}

export function closeDatabase(open: OpenDatabase | null): void {
  open?.raw.closeSync();
}

/** Solo per il primo avvio fallito o il ripristino: elimina il file del database. */
export function deleteDatabaseFile(name = DB_NAME): void {
  deleteDatabaseSync(name);
}
