/**
 * Database di test su `node:sqlite` (SQLite senza cifratura, ⚠️ AR-04).
 * Espone un client compatibile con quanto usa il driver Drizzle `better-sqlite3`, così i
 * repository girano su un motore sincrono come expo-sqlite in app.
 */
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
// eslint-disable-next-line import/no-unresolved -- modulo integrato di Node (>= 22.13)
import { DatabaseSync } from 'node:sqlite';

import migrationsBundle from '../../drizzle/migrations';
import { loadMigrations, migrateTo, type SqlExecutor } from '../../src/data/migrator';
import { schema, type Schema } from '../../src/data/schema';

type Params = unknown[];

function adapt(db: DatabaseSync) {
  const prepare = (sql: string) => {
    const stmt = db.prepare(sql);
    const rawStmt = db.prepare(sql);
    rawStmt.setReturnArrays(true);
    return {
      run: (...p: Params) => stmt.run(...(p as never[])),
      all: (...p: Params) => stmt.all(...(p as never[])),
      get: (...p: Params) => stmt.get(...(p as never[])),
      raw: () => ({
        all: (...p: Params) => rawStmt.all(...(p as never[])),
        get: (...p: Params) => rawStmt.get(...(p as never[])),
      }),
    };
  };
  const transaction = (fn: (...args: unknown[]) => unknown) => {
    const run =
      (mode: string) =>
      (...args: unknown[]) => {
        db.exec(`BEGIN ${mode}`);
        try {
          const result = fn(...args);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      };
    return { deferred: run('DEFERRED'), immediate: run('IMMEDIATE'), exclusive: run('EXCLUSIVE') };
  };
  return { prepare, transaction };
}

export function executorFor(db: DatabaseSync): SqlExecutor {
  return {
    exec: (sql) => db.exec(sql),
    getUserVersion: () =>
      (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
    setUserVersion: (v) => db.exec(`PRAGMA user_version = ${Math.trunc(v)}`),
    transaction: (fn) => {
      db.exec('BEGIN');
      try {
        fn();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export const testMigrations = loadMigrations(migrationsBundle);

export interface TestDatabase {
  raw: DatabaseSync;
  db: BetterSQLite3Database<Schema>;
  executor: SqlExecutor;
}

/** Crea un database in memoria con le migrazioni applicate fino a `version` (default: ultima). */
export function createTestDatabase(version?: number): TestDatabase {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  const executor = executorFor(raw);
  migrateTo(executor, testMigrations, version);
  const db = drizzle({ client: adapt(raw) as never, schema });
  return { raw, db, executor };
}
