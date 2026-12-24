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
        'backup_blob',
        'document',
        'document_file',
        'patient',
        'payment',
        'payment_allocation',
        'plan_installment',
        'plan_line',
        'treatment_plan',
        'treatment_type',
      ]),
    );
  });

  it('i convenzionati escono dal database e tutti gli altri dati restano', () => {
    // Un dispositivo che aveva già la tabella (schema 2) con dentro dei convenzionati.
    const { raw, executor } = createTestDatabase(2);
    const now = "'2026-12-11T10:00:00Z'";
    raw.exec(
      `INSERT INTO patient (id, first_name, last_name, search_key, created_at, updated_at) VALUES ('p', 'Mario', 'Rossi', 'rossi mario', ${now}, ${now})`,
    );
    raw.exec(
      `INSERT INTO appointment (id, patient_id, start_at, end_at, created_at, updated_at) VALUES ('a', 'p', '2026-12-12T08:00:00Z', '2026-12-12T08:45:00Z', ${now}, ${now})`,
    );
    raw.exec(
      `INSERT INTO external_appointment (id, start_at, end_at, note) VALUES ('x', '2026-12-12T09:00:00Z', '2026-12-12T09:45:00Z', 'M.R.')`,
    );
    const dump = () => ({
      patients: raw.prepare('SELECT * FROM patient').all(),
      appointments: raw.prepare('SELECT * FROM appointment').all(),
    });
    const before = dump();
    expect(migrateTo(executor, testMigrations)).toBe(latestVersion(testMigrations));
    expect(dump()).toEqual(before);
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%external%'").all();
    expect(tables).toEqual([]);
  });

  it('un database nuovo non ha nessuna tabella dei convenzionati', () => {
    const { raw } = createTestDatabase();
    expect(
      raw.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%external%'").all(),
    ).toEqual([]);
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

  it('impone le regole di percorsi, pagamenti e documenti', () => {
    const { raw } = createTestDatabase();
    const now = "'2026-12-11T10:00:00Z'";
    const ins = (sql: string) => raw.exec(sql);
    ins(
      `INSERT INTO patient (id, first_name, last_name, search_key, created_at, updated_at) VALUES ('p', 'Mario', 'Rossi', 'rossi mario', ${now}, ${now})`,
    );
    ins(
      `INSERT INTO treatment_type (id, name, price_cents, usual_duration_min, color, created_at, updated_at) VALUES ('t', 'Tecar', 5000, 45, 'blue', ${now}, ${now})`,
    );
    // Percorso a rate senza numero di rate: rifiutato.
    expect(() =>
      ins(
        `INSERT INTO treatment_plan (id, patient_id, title, start_on, weekly_frequency, payment_mode, created_at, updated_at) VALUES ('x', 'p', 'P', '2026-12-01', 2, 'installments', ${now}, ${now})`,
      ),
    ).toThrow();
    ins(
      `INSERT INTO treatment_plan (id, patient_id, title, start_on, weekly_frequency, payment_mode, installment_count, created_at, updated_at) VALUES ('pl', 'p', 'P', '2026-12-01', 2, 'installments', 2, ${now}, ${now})`,
    );
    ins(
      `INSERT INTO plan_line (id, plan_id, treatment_type_id, sessions_count, agreed_price_cents, duration_min, position, created_at, updated_at) VALUES ('l1', 'pl', 't', 10, 4500, 45, 0, ${now}, ${now})`,
    );
    // Stessa prestazione due volte nello stesso percorso: rifiutata.
    expect(() =>
      ins(
        `INSERT INTO plan_line (id, plan_id, treatment_type_id, sessions_count, agreed_price_cents, duration_min, position, created_at, updated_at) VALUES ('l2', 'pl', 't', 5, 4500, 45, 1, ${now}, ${now})`,
      ),
    ).toThrow();
    // Metodo di pagamento sconosciuto: rifiutato; bonifico ammesso (C-02).
    expect(() =>
      ins(
        `INSERT INTO payment (id, patient_id, amount_cents, paid_on, method, created_at, updated_at) VALUES ('y', 'p', 100, '2026-12-01', 'satispay', ${now}, ${now})`,
      ),
    ).toThrow();
    ins(
      `INSERT INTO payment (id, patient_id, plan_id, amount_cents, paid_on, method, created_at, updated_at) VALUES ('pay', 'p', 'pl', 22500, '2026-12-01', 'bank_transfer', ${now}, ${now})`,
    );
    // Documento con tipo non previsto: rifiutato.
    expect(() =>
      ins(
        `INSERT INTO document (id, patient_id, kind, title, document_on, files_count, total_size_bytes, source, created_at, updated_at) VALUES ('d', 'p', 'note', 'X', '2026-12-01', 1, 10, 'file', ${now}, ${now})`,
      ),
    ).toThrow();
  });
});
