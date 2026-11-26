// eslint-disable-next-line import/no-unresolved -- modulo integrato di Node
import { DatabaseSync } from 'node:sqlite';

import { latestVersion, migrateTo, pendingMigrations } from '../../src/data/migrator';
import { patient } from '../../src/data/schema';
import { createTestDatabase, executorFor, testMigrations } from '../support/nodeSqlite';

describe('migratore', () => {
  it('applica tutte le migrazioni e registra la versione in user_version', () => {
    const raw = new DatabaseSync(':memory:');
    const executor = executorFor(raw);
    expect(executor.getUserVersion()).toBe(0);
    const version = migrateTo(executor, testMigrations);
    expect(version).toBe(latestVersion(testMigrations));
    const tables = raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'appointment',
        'appointment_item',
        'patient',
        'payment',
        'payment_allocation',
        'session_series',
      ]),
    );
  });

  it('è idempotente', () => {
    const { executor } = createTestDatabase();
    expect(pendingMigrations(executor, testMigrations)).toHaveLength(0);
    expect(migrateTo(executor, testMigrations)).toBe(latestVersion(testMigrations));
  });

  it('rifiuta un database più recente dello schema conosciuto', () => {
    const { executor } = createTestDatabase();
    executor.setUserVersion(latestVersion(testMigrations) + 1);
    expect(() => migrateTo(executor, testMigrations)).toThrow(/aggiornare l'app/);
  });

  it('applica i vincoli dello schema', () => {
    const { db } = createTestDatabase();
    const now = new Date().toISOString();
    expect(() =>
      db
        .insert(patient)
        .values({
          id: 'p1',
          firstName: '',
          lastName: 'Rossi',
          searchKey: 'rossi',
          createdAt: now,
          updatedAt: now,
        })
        .run(),
    ).toThrow();
    db.insert(patient)
      .values({
        id: 'p2',
        firstName: 'Mario',
        lastName: 'Rossi',
        searchKey: 'rossi mario',
        createdAt: now,
        updatedAt: now,
      })
      .run();
    expect(db.select().from(patient).all()).toHaveLength(1);
  });
});
