import { randomBytes } from 'node:crypto';

import { createAppointment } from '../../src/application/appointments';
import {
  backupStatus,
  createBackup,
  inspectBackup,
  logBackup,
  restoreBackup,
  type BackupDeps,
} from '../../src/application/backup';
import type { AppContext } from '../../src/application/context';
import { makeIdGenerator } from '../../src/application/context';
import { createPatient, updatePatient } from '../../src/application/patients';
import { createTreatment } from '../../src/application/treatments';
import { listAppointmentsBetween } from '../../src/data/repositories/appointments';
import { countPatients, listPatients } from '../../src/data/repositories/patients';
import { deriveKey, type KdfParams } from '../../src/infra/security/crypto';
import { memoryVault } from '../support/memoryVault';
import { createTestDatabase } from '../support/nodeSqlite';

/** KDF leggera per i test: il formato è lo stesso, cambia solo il costo. */
const FAST_KDF: KdfParams = { algorithm: 'scrypt', N: 2 ** 10, r: 8, p: 1 };
const CODE = 'codice-di-prova-1';

function context(): AppContext {
  let t = Date.parse('2026-12-11T09:00:00Z');
  const now = () => new Date((t += 1000));
  return { db: createTestDatabase().db, now, newId: makeIdGenerator(now, (n) => randomBytes(n)) };
}

async function depsFor(
  code: string,
  schemaVersion = 1,
  vault = memoryVault(),
): Promise<BackupDeps> {
  const salt = new Uint8Array(randomBytes(16));
  const key = await deriveKey(code, salt, FAST_KDF);
  return {
    backupKey: async () => ({ key, salt, kdf: FAST_KDF, keyGeneration: 3 }),
    random: (n) => new Uint8Array(randomBytes(n)),
    schemaVersion,
    appVersion: '0.1.0',
    vault,
  };
}

function seed(ctx: AppContext) {
  const p = createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi', phone: '333 000 1234' });
  const t = createTreatment(ctx, {
    name: 'Tecarterapia',
    kind: 'session',
    priceCents: 5000,
    durationMin: 45,
    color: 'blue-900',
  });
  if (!p.ok || !t.ok) throw new Error('seed');
  createAppointment(ctx, {
    patientId: p.id,
    startAt: '2026-12-14T08:00:00.000Z',
    durationMin: 45,
    items: [{ treatmentTypeId: t.id, dueCents: 4500 }],
  });
  return p.id;
}

const WEEK: [string, string] = ['2026-12-14T00:00:00Z', '2026-12-21T00:00:00Z'];

describe('backup e ripristino', () => {
  it('ripristina esattamente i dati del backup', async () => {
    const ctx = context();
    const deps = await depsFor(CODE);
    const patientId = seed(ctx);
    const backup = await createBackup(ctx, deps);
    expect(backup.fileName).toMatch(/^kinesis-backup-\d{4}-\d{2}-\d{2}-\d{4}\.kbak$/);
    expect(backup.counts.patient).toBe(1);
    expect(backup.counts.appointmentItem).toBe(1);

    // Dopo il backup i dati cambiano…
    updatePatient(ctx, patientId, { firstName: 'Mario', lastName: 'Verdi' });
    createPatient(ctx, { firstName: 'Luca', lastName: 'Bianchi' });
    expect(countPatients(ctx.db)).toBe(2);

    // …e il ripristino li riporta com'erano.
    const header = await inspectBackup(backup.bytes, 1);
    expect(header.ok && header.header.keyGeneration).toBe(3);
    const r = await restoreBackup(ctx, deps, backup.bytes, CODE);
    expect(r.ok).toBe(true);
    expect(listPatients(ctx.db).map((p) => p.lastName)).toEqual(['Rossi']);
    expect(listAppointmentsBetween(ctx.db, ...WEEK)[0]?.items[0]?.dueCents).toBe(4500);
    // Il backup di sicurezza contiene i dati che c'erano prima del ripristino.
    if (r.ok) expect(r.safetyBackup.counts.patient).toBe(2);
  });

  it('si ripristina su un altro dispositivo con un altro codice dell’app', async () => {
    const source = context();
    seed(source);
    const backup = await createBackup(source, await depsFor(CODE));
    const target = context();
    const r = await restoreBackup(target, await depsFor('altro-codice-99'), backup.bytes, CODE);
    expect(r.ok).toBe(true);
    expect(countPatients(target.db)).toBe(1);
  });

  it('codice errato, file alterato o non valido: i dati attuali restano intatti', async () => {
    const ctx = context();
    const deps = await depsFor(CODE);
    seed(ctx);
    const backup = await createBackup(ctx, deps);
    createPatient(ctx, { firstName: 'Luca', lastName: 'Bianchi' });

    expect(await restoreBackup(ctx, deps, backup.bytes, 'sbagliato')).toEqual({
      ok: false,
      code: 'wrong_code_or_corrupted',
    });
    const tampered = backup.bytes.slice();
    tampered[tampered.length - 5]! ^= 1;
    expect(await restoreBackup(ctx, deps, tampered, CODE)).toEqual({
      ok: false,
      code: 'wrong_code_or_corrupted',
    });
    // Anche l'intestazione in chiaro è autenticata: cambiarla fa fallire la decifratura.
    const header = backup.bytes.slice();
    const i = new TextDecoder().decode(header).indexOf('"appVersion":"0.1.0"');
    header[i + 15] = '9'.charCodeAt(0);
    expect(await restoreBackup(ctx, deps, header, CODE)).toEqual({
      ok: false,
      code: 'wrong_code_or_corrupted',
    });
    expect(await inspectBackup(new TextEncoder().encode('ciao'), 1)).toEqual({
      ok: false,
      code: 'not_a_backup',
    });
    expect(countPatients(ctx.db)).toBe(2);
  });

  it('rifiuta un backup di una versione più recente dell’app', async () => {
    const ctx = context();
    seed(ctx);
    const backup = await createBackup(ctx, await depsFor(CODE, 2));
    expect(await inspectBackup(backup.bytes, 1)).toEqual({ ok: false, code: 'schema_newer' });
    expect(await restoreBackup(ctx, await depsFor(CODE, 1), backup.bytes, CODE)).toEqual({
      ok: false,
      code: 'schema_newer',
    });
  });

  it('stato del backup dal registro', async () => {
    const ctx = context();
    expect(backupStatus(ctx).health).toBe('never');
    const backup = await createBackup(ctx, await depsFor(CODE));
    logBackup(ctx, backup, { kind: 'manual', destination: 'local', schemaVersion: 1, ok: true });
    expect(backupStatus(ctx).health).toBe('never'); // una copia solo locale non basta
    logBackup(ctx, backup, { kind: 'manual', destination: 'file', schemaVersion: 1, ok: true });
    expect(backupStatus(ctx).health).toBe('ok');
  });
});
