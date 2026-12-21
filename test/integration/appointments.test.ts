import { randomBytes } from 'node:crypto';

import {
  countPastToMark,
  createAppointment,
  deleteAppointment,
  markPastAsDone,
  moveAppointment,
  restoreAppointment,
  setAppointmentStatus,
  updateAppointment,
} from '../../src/application/appointments';
import type { AppContext } from '../../src/application/context';
import { markReminderOpened, upcomingReminders } from '../../src/application/reminders';
import { makeIdGenerator } from '../../src/application/context';
import { createPatient } from '../../src/application/patients';
import { createTreatment } from '../../src/application/treatments';
import {
  getAppointmentView,
  lastTreatmentForPatient,
  listAppointmentsBetween,
  listPatientAppointments,
  nextAppointment,
} from '../../src/data/repositories/appointments';
import { getPatient } from '../../src/data/repositories/patients';
import { createTestDatabase } from '../support/nodeSqlite';

/** Orologio fisso alle 12:00 UTC del 3 novembre 2026, avanzabile a mano. */
function setup() {
  let t = Date.parse('2026-11-03T12:00:00Z');
  const now = () => new Date(t);
  const ctx: AppContext = {
    db: createTestDatabase().db,
    now,
    newId: makeIdGenerator(
      () => new Date((t += 1)),
      (n) => randomBytes(n),
    ),
  };
  const patient = createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' });
  const other = createPatient(ctx, { firstName: 'Luca', lastName: 'Bianchi' });
  const tecar = createTreatment(ctx, {
    name: 'Tecarterapia',
    kind: 'session',
    priceCents: 5000,
    durationMin: 45,
    color: 'blue-900',
  });
  const massage = createTreatment(ctx, {
    name: 'Massoterapia',
    kind: 'session',
    priceCents: 4000,
    durationMin: 30,
    color: 'blue-100',
  });
  if (!patient.ok || !other.ok || !tecar.ok || !massage.ok) throw new Error('setup');
  return {
    ctx,
    patientId: patient.id,
    otherId: other.id,
    tecarId: tecar.id,
    massageId: massage.id,
  };
}

describe('appuntamenti', () => {
  it('crea una seduta con due prestazioni e la ritrova nel calendario', () => {
    const { ctx, patientId, tecarId, massageId } = setup();
    const r = createAppointment(ctx, {
      patientId,
      startAt: '2026-11-04T08:00:00.000Z',
      durationMin: 60,
      items: [
        { treatmentTypeId: tecarId, dueCents: 4500 },
        { treatmentTypeId: massageId, dueCents: 0 },
      ],
      notes: '  portare referto ',
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const view = getAppointmentView(ctx.db, r.id)!;
    expect(view.endAt).toBe('2026-11-04T09:00:00.000Z');
    expect(view.notes).toBe('portare referto');
    expect(view.items.map((i) => [i.treatmentName, i.dueCents])).toEqual([
      ['Tecarterapia', 4500],
      ['Massoterapia', 0],
    ]);
    // Il paziente risale tra i recenti.
    expect(getPatient(ctx.db, patientId)!.lastUsedAt).not.toBeNull();
    // Intervallo della settimana: c'è; giorno dopo: no.
    expect(
      listAppointmentsBetween(ctx.db, '2026-11-02T00:00:00Z', '2026-11-09T00:00:00Z'),
    ).toHaveLength(1);
    expect(
      listAppointmentsBetween(ctx.db, '2026-11-05T00:00:00Z', '2026-11-06T00:00:00Z'),
    ).toHaveLength(0);
    expect(lastTreatmentForPatient(ctx.db, patientId)).toBe(tecarId);
  });

  it('ammette le sovrapposizioni e rifiuta i dati non validi', () => {
    const { ctx, patientId, otherId, tecarId } = setup();
    const at = { startAt: '2026-11-04T08:00:00.000Z', durationMin: 45 };
    const items = [{ treatmentTypeId: tecarId, dueCents: 5000 }];
    expect(createAppointment(ctx, { patientId, ...at, items }).ok).toBe(true);
    expect(createAppointment(ctx, { patientId: otherId, ...at, items }).ok).toBe(true);
    expect(createAppointment(ctx, { patientId: 'nessuno', ...at, items })).toEqual({
      ok: false,
      errors: ['patient_required'],
    });
    expect(createAppointment(ctx, { patientId, ...at, items: [] })).toEqual({
      ok: false,
      errors: ['items_required'],
    });
  });

  it('modifica, sposta e non trascina gli svolti', () => {
    const { ctx, patientId, otherId, tecarId, massageId } = setup();
    const r = createAppointment(ctx, {
      patientId,
      startAt: '2026-11-04T08:00:00.000Z',
      durationMin: 45,
      items: [{ treatmentTypeId: tecarId, dueCents: 5000 }],
    });
    if (!r.ok) throw new Error();
    const moved = moveAppointment(
      ctx,
      r.id,
      '2026-11-05T09:30:00.000Z',
      '2026-11-05T10:15:00.000Z',
    );
    expect(moved).toEqual({
      ok: true,
      previous: { startAt: '2026-11-04T08:00:00.000Z', endAt: '2026-11-04T08:45:00.000Z' },
    });
    expect(setAppointmentStatus(ctx, r.id, 'done')).toBe(true);
    expect(moveAppointment(ctx, r.id, '2026-11-06T09:00:00Z', '2026-11-06T10:00:00Z')).toEqual({
      ok: false,
      reason: 'done',
    });
    const upd = updateAppointment(ctx, r.id, {
      patientId: otherId,
      startAt: '2026-11-06T09:00:00.000Z',
      durationMin: 30,
      items: [{ treatmentTypeId: massageId, dueCents: 3500 }],
    });
    expect(upd.ok).toBe(true);
    const view = getAppointmentView(ctx.db, r.id)!;
    expect([view.lastName, view.endAt, view.status]).toEqual([
      'Bianchi',
      '2026-11-06T09:30:00.000Z',
      'done',
    ]);
    expect(view.items.map((i) => i.treatmentName)).toEqual(['Massoterapia']);
    expect(listPatientAppointments(ctx.db, otherId)).toHaveLength(1);
  });

  it('segna svolti in blocco solo i passati programmati', () => {
    const { ctx, patientId, tecarId } = setup();
    const items = [{ treatmentTypeId: tecarId, dueCents: 5000 }];
    // Ora fissa: 12:00 UTC. Due passati, uno futuro.
    for (const startAt of ['2026-11-03T08:00:00Z', '2026-11-03T10:00:00Z', '2026-11-03T15:00:00Z'])
      createAppointment(ctx, { patientId, startAt, durationMin: 45, items });
    const day: [string, string] = ['2026-11-03T00:00:00Z', '2026-11-04T00:00:00Z'];
    expect(countPastToMark(ctx, ...day)).toBe(2);
    expect(markPastAsDone(ctx, ...day)).toBe(2);
    expect(countPastToMark(ctx, ...day)).toBe(0);
    expect(nextAppointment(ctx.db, ctx.now().toISOString())?.startAt).toBe(
      '2026-11-03T15:00:00.000Z',
    );
  });

  it('elimina con possibilità di annullare', () => {
    const { ctx, patientId, tecarId } = setup();
    const r = createAppointment(ctx, {
      patientId,
      startAt: '2026-11-04T08:00:00.000Z',
      durationMin: 45,
      items: [{ treatmentTypeId: tecarId, dueCents: 5000 }],
    });
    if (!r.ok) throw new Error();
    const del = deleteAppointment(ctx, r.id);
    expect(del.ok).toBe(true);
    expect(getAppointmentView(ctx.db, r.id)).toBeUndefined();
    if (!del.ok) return;
    expect(del.paidCents).toBe(0);
    restoreAppointment(ctx, del.snapshot);
    expect(getAppointmentView(ctx.db, r.id)?.items).toHaveLength(1);
  });
});

describe('promemoria di domani', () => {
  it('elenca i programmati di domani con il messaggio e segna quelli aperti', () => {
    const { ctx, patientId, tecarId } = setup();
    // "Adesso" è martedì 3 novembre 2026 alle 12 UTC: domani è mercoledì 4.
    const items = [{ treatmentTypeId: tecarId, dueCents: 5000 }];
    const a = createAppointment(ctx, {
      patientId,
      startAt: '2026-11-04T09:30:00Z',
      durationMin: 45,
      items,
    });
    createAppointment(ctx, { patientId, startAt: '2026-11-05T09:30:00Z', durationMin: 45, items });
    if (!a.ok) throw new Error();
    const [day] = upcomingReminders(ctx);
    expect(day?.date).toBe('2026-11-04');
    expect(day?.appointments).toHaveLength(1);
    expect(day?.appointments[0]?.text).toContain('mercoledì 4 novembre alle 10:30');
    expect(day?.appointments[0]?.link).toBeNull(); // il paziente di prova non ha telefono
    expect(markReminderOpened(ctx, a.id)).toBe(true);
    expect(upcomingReminders(ctx)[0]?.appointments[0]?.reminderOpenedAt).not.toBeNull();
  });
});
