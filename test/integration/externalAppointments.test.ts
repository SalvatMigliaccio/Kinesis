import { randomBytes } from 'node:crypto';

import { createAppointment, setAppointmentStatus } from '../../src/application/appointments';
import { createBackup, restoreBackup, type BackupDeps } from '../../src/application/backup';
import { makeIdGenerator, type AppContext } from '../../src/application/context';
import {
  createExternal,
  createExternalCycle,
  deleteExternal,
  EXTERNAL_PURGE_INTERVAL_MS,
  followingInCycle,
  getExternalAppointment,
  moveExternal,
  nextExternal,
  previewExternalCycle,
  purgeEndedExternal,
  scheduleExternalPurge,
  updateExternal,
} from '../../src/application/externalAppointments';
import {
  externalKeyFromDbKey,
  openExternalStore,
  type ExternalStore,
} from '../../src/application/externalStore';
import { createPatient } from '../../src/application/patients';
import { markAppointmentPaid, toCollectList } from '../../src/application/payments';
import { createPlan, previewGeneration } from '../../src/application/plans';
import { incomeExportFile, periodReport } from '../../src/application/reports';
import { createTreatment } from '../../src/application/treatments';
import { readSnapshot } from '../../src/data/backup/snapshot';
import { listAppointmentsBetween } from '../../src/data/repositories/appointments';
import type { ExternalAppointment } from '../../src/domain/externalAppointments';
import {
  instantToLocalDate,
  instantToLocalTime,
  isoWeekday,
  periodContaining,
} from '../../src/domain/time';
import { deriveKey, type KdfParams } from '../../src/infra/security/crypto';
import { memoryExternalFile } from '../support/memoryExternalFile';
import { memoryVault } from '../support/memoryVault';
import { createTestDatabase } from '../support/nodeSqlite';

const ALL: [string, string] = ['2000-01-01T00:00:00Z', '2100-01-01T00:00:00Z'];
const DB_KEY = 'a1'.repeat(32);
const random = (n: number) => new Uint8Array(randomBytes(n));

/** Orologio fisso alle 12:00 UTC (13:00 a Roma) di martedì 3 novembre 2026, avanzabile. */
function setup() {
  let t = Date.parse('2026-11-03T12:00:00Z');
  let ids = t;
  const test = createTestDatabase();
  const ctx: AppContext = {
    db: test.db,
    now: () => new Date(t),
    newId: makeIdGenerator(
      () => new Date((ids += 1)),
      (n) => randomBytes(n),
    ),
  };
  const file = memoryExternalFile();
  const store = openExternalStore(file, externalKeyFromDbKey(DB_KEY), random);
  const p = createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' });
  const tr = createTreatment(ctx, {
    name: 'Tecarterapia',
    kind: 'session',
    priceCents: 5000,
    durationMin: 45,
    color: 'blue-900',
  });
  if (!p.ok || !tr.ok) throw new Error('setup');
  return {
    ctx,
    raw: test.raw,
    store,
    file,
    patientId: p.id,
    treatmentId: tr.id,
    setNow: (iso: string) => {
      t = Date.parse(iso);
    },
    externals: () => [...store.all()],
  };
}

function single(
  ctx: AppContext,
  store: ExternalStore,
  startAt: string,
  durationMin = 45,
  note = 'M.R.',
) {
  const r = createExternal(ctx, store, { startAt, durationMin, note });
  if (!r.ok) throw new Error(r.errors.join());
  return r.id;
}

/** Ciclo di 10 sedute lun/mer/ven alle 10:00 da mercoledì 4 novembre 2026. */
function tenCycle(ctx: AppContext, store: ExternalStore, note = 'M.R.') {
  const r = createExternalCycle(ctx, store, {
    fromOn: '2026-11-04',
    weekdays: [1, 3, 5],
    time: '10:00',
    durationMin: 45,
    sessions: 10,
    note,
  });
  if (!r.ok) throw new Error(r.errors.join());
  return r.cycleId;
}

const numbers = (rows: ExternalAppointment[]) => rows.map((r) => r.sessionNumber);

describe('appuntamenti esterni / convenzionati', () => {
  it('salva solo orari, nota e posizione nel ciclo, senza paziente né importo', () => {
    const { ctx, store, externals } = setup();
    single(ctx, store, '2026-11-05T09:00:00Z');
    const [row] = externals();
    expect(Object.keys(row!).sort()).toEqual(
      ['cycleId', 'endAt', 'id', 'note', 'sessionNumber', 'sessionTotal', 'startAt'].sort(),
    );
    expect(row).toMatchObject({
      endAt: '2026-11-05T09:45:00.000Z',
      note: 'M.R.',
      cycleId: null,
      sessionNumber: null,
    });
    // Nota troppo lunga (nomi completi): rifiutata.
    expect(
      createExternal(ctx, store, {
        startAt: '2026-11-05T09:00:00Z',
        durationMin: 45,
        note: 'Mario Rossi di via Roma 12, interno 4, scala B',
      }),
    ).toEqual({ ok: false, errors: ['note_too_long'] });
  });

  it('non stanno nel database: il database resta identico', () => {
    const { ctx, store, raw } = setup();
    const dump = () =>
      (
        raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
          name: string;
        }[]
      ).map(({ name }) => JSON.stringify(raw.prepare(`SELECT * FROM "${name}"`).all()));
    const before = dump();
    tenCycle(ctx, store, 'Q.Q.');
    single(ctx, store, '2026-11-05T09:00:00Z');
    expect(dump()).toEqual(before);
    expect(dump().join()).not.toContain('Q.Q.');
  });

  it('il file è cifrato, si rilegge solo con la chiave giusta e sparisce quando è vuoto', () => {
    const { ctx, store, file } = setup();
    single(ctx, store, '2026-11-05T09:00:00Z', 45, 'Z.Z.');
    expect(file.bytes).not.toBeNull();
    const asText = new TextDecoder('latin1').decode(file.bytes!);
    expect(asText).not.toContain('Z.Z.');
    expect(asText).not.toContain('2026-11-05');
    // Riaperto con la stessa chiave (nuovo sblocco): stessi dati.
    const reopened = openExternalStore(file, externalKeyFromDbKey(DB_KEY), random);
    expect(reopened.all()).toEqual(store.all());
    // Con un'altra chiave non si legge nulla e il file illeggibile si elimina.
    const other = openExternalStore(file, externalKeyFromDbKey('b2'.repeat(32)), random);
    expect(other.all()).toEqual([]);
    expect(file.bytes).toBeNull();
    // Eliminato l'ultimo appuntamento non resta nessun file.
    const again = setup();
    const x = single(again.ctx, again.store, '2026-11-05T09:00:00Z');
    expect(again.file.bytes).not.toBeNull();
    deleteExternal(again.store, x);
    expect(again.file.bytes).toBeNull();
  });

  it('un salvataggio fallito non cambia nulla (o tutto o niente)', () => {
    const { ctx, store, file } = setup();
    single(ctx, store, '2026-11-05T09:00:00Z');
    const saved = file.bytes;
    const failing = openExternalStore(
      {
        read: () => saved,
        write: () => {
          throw new Error('disco pieno');
        },
        remove: () => {},
      },
      externalKeyFromDbKey(DB_KEY),
      random,
    );
    expect(failing.all()).toHaveLength(1);
    expect(() => tenCycle(ctx, failing)).toThrow('disco pieno');
    expect(failing.all()).toHaveLength(1);
  });

  it('un esterno futuro o in corso resta; uno terminato si elimina (fine, non inizio)', () => {
    const { ctx, store, externals, setNow } = setup();
    const future = single(ctx, store, '2026-11-03T15:00:00Z');
    // In corso: iniziato alle 11:30, finisce alle 12:15 (adesso sono le 12:00).
    const running = single(ctx, store, '2026-11-03T11:30:00Z');
    const ended = single(ctx, store, '2026-11-03T10:00:00Z'); // finito alle 10:45
    expect(purgeEndedExternal(ctx, store)).toBe(1);
    expect(externals().map((r) => r.id)).toEqual([running, future]);
    // Alle 12:15 esatte quello in corso è terminato.
    setNow('2026-11-03T12:15:00Z');
    expect(purgeEndedExternal(ctx, store)).toBe(1);
    expect(externals().map((r) => r.id)).toEqual([future]);
    expect(getExternalAppointment(store, ended)).toBeUndefined();
  });

  it('pulizia all’avvio e poi ogni 15 minuti', () => {
    jest.useFakeTimers();
    try {
      const { ctx, store, externals, setNow } = setup();
      single(ctx, store, '2026-11-03T10:00:00Z'); // già terminato all'avvio
      const soon = single(ctx, store, '2026-11-03T12:00:00Z', 20); // finisce alle 12:20
      const later = single(ctx, store, '2026-11-03T18:00:00Z');
      let runs = 0;
      const stop = scheduleExternalPurge(() => {
        runs++;
        purgeEndedExternal(ctx, store);
      });
      expect(runs).toBe(1);
      expect(externals().map((r) => r.id)).toEqual([soon, later]);
      setNow('2026-11-03T12:15:00Z');
      jest.advanceTimersByTime(EXTERNAL_PURGE_INTERVAL_MS);
      expect(runs).toBe(2);
      expect(externals()).toHaveLength(2);
      setNow('2026-11-03T12:30:00Z');
      jest.advanceTimersByTime(EXTERNAL_PURGE_INTERVAL_MS);
      expect(runs).toBe(3);
      expect(externals().map((r) => r.id)).toEqual([later]);
      stop();
      jest.advanceTimersByTime(EXTERNAL_PURGE_INTERVAL_MS * 4);
      expect(runs).toBe(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it('un ciclo di 10 sedute genera 10 appuntamenti nei giorni giusti, numerati da 1 a 10', () => {
    const { ctx, store, externals } = setup();
    const cycleId = tenCycle(ctx, store);
    const rows = externals();
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => r.cycleId === cycleId && r.sessionTotal === 10)).toBe(true);
    expect(numbers(rows)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(rows.map((r) => instantToLocalDate(r.startAt))).toEqual([
      '2026-11-04',
      '2026-11-06',
      '2026-11-09',
      '2026-11-11',
      '2026-11-13',
      '2026-11-16',
      '2026-11-18',
      '2026-11-20',
      '2026-11-23',
      '2026-11-25',
    ]);
    expect(rows.every((r) => [1, 3, 5].includes(isoWeekday(instantToLocalDate(r.startAt))))).toBe(
      true,
    );
    expect(rows.every((r) => instantToLocalTime(r.startAt) === '10:00')).toBe(true);
    expect(rows.every((r) => instantToLocalTime(r.endAt) === '10:45')).toBe(true);
  });

  it('il ciclo rispetta l’ora locale anche a cavallo del cambio dell’ora legale', () => {
    const { ctx, store, externals } = setup();
    const r = createExternalCycle(ctx, store, {
      fromOn: '2027-03-26',
      weekdays: [1, 5],
      time: '18:00',
      durationMin: 30,
      sessions: 3,
    });
    expect(r.ok).toBe(true);
    expect(externals().map((x) => instantToLocalTime(x.startAt))).toEqual([
      '18:00',
      '18:00',
      '18:00',
    ]);
  });

  it('con dati non validi il ciclo non crea nulla', () => {
    const { ctx, store, externals } = setup();
    expect(
      createExternalCycle(ctx, store, {
        fromOn: '2026-11-04',
        weekdays: [],
        time: '10:00',
        durationMin: 45,
        sessions: 10,
      }),
    ).toEqual({ ok: false, errors: ['weekdays_required'] });
    expect(externals()).toHaveLength(0);
  });

  it('quando la prima seduta termina restano le altre 9 con la numerazione invariata', () => {
    const { ctx, store, externals, setNow } = setup();
    tenCycle(ctx, store);
    // Mercoledì 4 novembre alle 10:45 ora italiana (09:45 UTC) termina la prima.
    setNow('2026-11-04T09:45:00Z');
    expect(purgeEndedExternal(ctx, store)).toBe(1);
    const rows = externals();
    expect(numbers(rows)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(rows.every((r) => r.sessionTotal === 10)).toBe(true);
  });

  it('spostare o modificare una seduta non cambia le altre', () => {
    const { ctx, store, externals } = setup();
    tenCycle(ctx, store);
    const before = externals();
    const third = before[2]!;
    expect(moveExternal(store, third.id, '2026-11-10T15:00:00Z', '2026-11-10T16:00:00Z').ok).toBe(
      true,
    );
    const fifth = before[4]!;
    expect(
      updateExternal(store, fifth.id, {
        startAt: '2026-11-13T08:00:00Z',
        durationMin: 30,
        note: 'X.Y.',
      }),
    ).toEqual({ ok: true, id: fifth.id });
    const after = new Map(externals().map((r) => [r.id, r]));
    expect(after.get(third.id)).toMatchObject({
      startAt: '2026-11-10T15:00:00.000Z',
      endAt: '2026-11-10T16:00:00.000Z',
      sessionNumber: 3,
      sessionTotal: 10,
    });
    expect(after.get(fifth.id)).toMatchObject({ note: 'X.Y.', sessionNumber: 5 });
    for (const r of before)
      if (r.id !== third.id && r.id !== fifth.id) expect(after.get(r.id)).toEqual(r);
  });

  it('"questa e le successive" non tocca le precedenti né altri cicli', () => {
    const { ctx, store, externals } = setup();
    const a = tenCycle(ctx, store, 'A.A.');
    const b = tenCycle(ctx, store, 'B.B.');
    const lone = single(ctx, store, '2026-11-20T08:00:00Z');
    const sixthA = externals().find((r) => r.cycleId === a && r.sessionNumber === 6)!;
    expect(followingInCycle(store, sixthA)).toBe(4);
    expect(deleteExternal(store, sixthA.id, 'following')).toBe(5);
    const rows = externals();
    expect(numbers(rows.filter((r) => r.cycleId === a))).toEqual([1, 2, 3, 4, 5]);
    expect(numbers(rows.filter((r) => r.cycleId === b))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(rows.some((r) => r.id === lone)).toBe(true);
    // "Solo questa": tolta la 2 del ciclo B, la 3 resta "3 di 10".
    const secondB = rows.find((r) => r.cycleId === b && r.sessionNumber === 2)!;
    expect(deleteExternal(store, secondB.id, 'one')).toBe(1);
    expect(numbers(externals().filter((r) => r.cycleId === b))).toEqual([
      1, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('del ciclo non resta nulla quando l’ultima seduta viene cancellata', () => {
    const { ctx, store, externals, file } = setup();
    tenCycle(ctx, store);
    deleteExternal(store, externals()[0]!.id, 'following');
    expect(externals()).toHaveLength(0);
    expect(file.bytes).toBeNull();
  });

  it('la pulizia non tocca mai gli appuntamenti normali passati', () => {
    const { ctx, store, patientId, treatmentId, externals, setNow } = setup();
    const past = createAppointment(ctx, {
      patientId,
      startAt: '2026-10-01T08:00:00Z',
      durationMin: 45,
      items: [{ treatmentTypeId: treatmentId, dueCents: 5000 }],
    });
    const pastScheduled = createAppointment(ctx, {
      patientId,
      startAt: '2026-11-02T08:00:00Z',
      durationMin: 45,
      items: [{ treatmentTypeId: treatmentId, dueCents: 5000 }],
    });
    if (!past.ok || !pastScheduled.ok) throw new Error('appointment');
    setAppointmentStatus(ctx, past.id, 'done');
    single(ctx, store, '2026-11-02T08:00:00Z');
    const before = listAppointmentsBetween(ctx.db, ...ALL);
    setNow('2027-06-01T00:00:00Z');
    purgeEndedExternal(ctx, store);
    expect(externals()).toHaveLength(0);
    expect(listAppointmentsBetween(ctx.db, ...ALL)).toEqual(before);
  });

  it('prossimo appuntamento: il primo convenzionato che inizia dopo adesso', () => {
    const { ctx, store } = setup();
    single(ctx, store, '2026-11-03T11:30:00Z'); // in corso: non è il "prossimo"
    const next = single(ctx, store, '2026-11-03T15:00:00Z');
    single(ctx, store, '2026-11-04T15:00:00Z');
    expect(nextExternal(store, ctx.now().toISOString())?.id).toBe(next);
  });

  it('le sovrapposizioni contano sia i normali sia gli esterni, solo come avviso', () => {
    const { ctx, store, patientId, treatmentId } = setup();
    createAppointment(ctx, {
      patientId,
      startAt: '2026-11-04T09:15:00Z',
      durationMin: 30,
      items: [{ treatmentTypeId: treatmentId, dueCents: 5000 }],
    });
    single(ctx, store, '2026-11-06T09:00:00Z');
    const preview = previewExternalCycle(ctx, store, {
      fromOn: '2026-11-04',
      weekdays: [1, 3, 5],
      time: '10:00',
      durationMin: 45,
      sessions: 4,
    });
    expect(preview.map((p) => p.overlapping)).toEqual([1, 1, 0, 0]);
    // Anche l'anteprima delle sedute di un percorso vede l'esterno occupato.
    const plan = createPlan(ctx, patientId, {
      title: 'Spalla',
      startOn: '2026-11-06',
      weeklyFrequency: 1,
      paymentMode: 'per_session',
      lines: [
        { treatmentTypeId: treatmentId, sessionsCount: 1, agreedPriceCents: 4500, durationMin: 45 },
      ],
    });
    if (!plan.ok) throw new Error('plan');
    const options = { fromOn: '2026-11-06', slots: [{ weekday: 5, time: '10:00' }] };
    expect(previewGeneration(ctx, plan.id, options)[0]?.overlapping).toBe(0);
    expect(
      previewGeneration(ctx, plan.id, { ...options, externalBusy: store.all() })[0]?.overlapping,
    ).toBe(1);
  });

  it('rendicontazione, statistiche ed esportazioni sono identiche con e senza esterni', () => {
    const { ctx, store, patientId, treatmentId, setNow } = setup();
    const visit = (startAt: string) => {
      const r = createAppointment(ctx, {
        patientId,
        startAt,
        durationMin: 45,
        items: [{ treatmentTypeId: treatmentId, dueCents: 5000 }],
      });
      if (!r.ok) throw new Error('visit');
      setAppointmentStatus(ctx, r.id, 'done');
      return r.id;
    };
    markAppointmentPaid(ctx, visit('2026-11-02T08:00:00Z'), 'card');
    visit('2026-11-03T08:00:00Z');
    const period = periodContaining('month', '2026-11-15');
    const measure = () => ({
      report: periodReport(ctx, period),
      patientReport: periodReport(ctx, period, patientId),
      toCollect: toCollectList(ctx),
      csv: new TextDecoder().decode(incomeExportFile(ctx, period, null, 'csv').bytes),
      snapshot: readSnapshot(ctx.db),
    });
    const without = measure();
    tenCycle(ctx, store);
    single(ctx, store, '2026-11-02T10:00:00Z'); // nel passato, ancora da pulire
    single(ctx, store, '2026-11-03T08:00:00Z'); // stesso orario di una visita
    expect(measure()).toEqual(without);
    setNow('2026-11-30T12:00:00Z');
    const later = measure();
    purgeEndedExternal(ctx, store);
    expect(measure()).toEqual(later);
  });
});

describe('backup e appuntamenti esterni', () => {
  const FAST_KDF: KdfParams = { algorithm: 'scrypt', N: 2 ** 10, r: 8, p: 1 };
  const CODE = 'codice-di-prova-1';
  async function deps(schemaVersion: number): Promise<BackupDeps> {
    const salt = new Uint8Array(randomBytes(16));
    const key = await deriveKey(CODE, salt, FAST_KDF);
    return {
      backupKey: async () => ({ key, salt, kdf: FAST_KDF, keyGeneration: 1 }),
      random,
      schemaVersion,
      appVersion: '0.1.0',
      vault: memoryVault(),
    };
  }

  it('non vanno nel backup e il ripristino non li tocca', async () => {
    const { ctx, store, externals } = setup();
    tenCycle(ctx, store, 'Z.Z.');
    const backup = await createBackup(ctx, await deps(3));
    expect(JSON.stringify(readSnapshot(ctx.db))).not.toContain('Z.Z.');
    const kept = externals();
    const r = await restoreBackup(ctx, await deps(3), backup.bytes, CODE);
    expect(r.ok).toBe(true);
    expect(externals()).toEqual(kept);
  });

  it('i backup degli schemi precedenti (1 e 2) si ripristinano ancora', async () => {
    for (const version of [1, 2]) {
      const old = setup();
      const backup = await createBackup(old.ctx, await deps(version));
      const { ctx } = setup();
      const r = await restoreBackup(ctx, await deps(3), backup.bytes, CODE);
      expect(r.ok).toBe(true);
    }
  });
});
