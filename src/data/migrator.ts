/**
 * Migratore proprio (ADR-13): applica le migrazioni generate da drizzle-kit fino a una versione
 * precisa. La versione dello schema è il numero di migrazioni applicate, salvato in
 * `PRAGMA user_version`. Serve anche al ripristino di backup creati con schemi precedenti.
 */

/** Esecutore SQL sincrono minimo: implementato da expo-sqlite in app e da node:sqlite nei test. */
export interface SqlExecutor {
  exec(sql: string): void;
  getUserVersion(): number;
  setUserVersion(version: number): void;
  transaction(fn: () => void): void;
}

export interface MigrationBundle {
  journal: { entries: readonly { idx: number; tag: string }[] };
  migrations: Readonly<Record<string, string>>;
}

export interface Migration {
  version: number; // 1-based: dopo averla applicata, user_version = version
  tag: string;
  statements: string[];
}

const BREAKPOINT = '--> statement-breakpoint';

export function loadMigrations(bundle: MigrationBundle): Migration[] {
  const entries = [...bundle.journal.entries].sort((a, b) => a.idx - b.idx);
  return entries.map((entry, position) => {
    if (entry.idx !== position) {
      throw new Error(`Journal delle migrazioni non contiguo all'indice ${position}`);
    }
    const key = `m${String(entry.idx).padStart(4, '0')}`;
    const sql = bundle.migrations[key];
    if (sql === undefined) throw new Error(`Migrazione mancante: ${key} (${entry.tag})`);
    const statements = sql
      .split(BREAKPOINT)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return { version: entry.idx + 1, tag: entry.tag, statements };
  });
}

export function latestVersion(migrations: readonly Migration[]): number {
  return migrations.length;
}

/** Versioni ancora da applicare per arrivare a `target` (default: l'ultima). */
export function pendingMigrations(
  db: SqlExecutor,
  migrations: readonly Migration[],
  target = latestVersion(migrations),
): Migration[] {
  const current = db.getUserVersion();
  if (target > migrations.length) {
    throw new Error(`Versione di schema ${target} sconosciuta (disponibili: ${migrations.length})`);
  }
  if (current > target) {
    throw new Error(
      `Il database è alla versione ${current}, più recente di ${target}: aggiornare l'app.`,
    );
  }
  return migrations.filter((m) => m.version > current && m.version <= target);
}

/** Applica le migrazioni mancanti fino a `target`, una transazione per migrazione. */
export function migrateTo(
  db: SqlExecutor,
  migrations: readonly Migration[],
  target = latestVersion(migrations),
): number {
  for (const migration of pendingMigrations(db, migrations, target)) {
    db.transaction(() => {
      for (const statement of migration.statements) db.exec(statement);
      db.setUserVersion(migration.version);
    });
  }
  return db.getUserVersion();
}
