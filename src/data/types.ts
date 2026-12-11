import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type { Schema } from './schema';

/**
 * Database sincrono di Drizzle: expo-sqlite in app, node:sqlite (driver better-sqlite3) nei test.
 * Repository e casi d'uso dipendono solo da questo tipo.
 */
// Il tipo del risultato di `run` cambia tra i driver, quindi resta generico.
export type Db = BaseSQLiteDatabase<'sync', any, Schema>;

/** Transazione o database: le funzioni dei repository accettano entrambi. */
export type DbOrTx = Parameters<Parameters<Db['transaction']>[0]>[0] | Db;
