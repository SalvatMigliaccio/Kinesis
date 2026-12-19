import { randomBytes } from 'node:crypto';

import type { AppContext } from '../../src/application/context';
import { makeIdGenerator } from '../../src/application/context';
import {
  archivePatient,
  createPatient,
  deletePatient,
  unarchivePatient,
  updatePatient,
} from '../../src/application/patients';
import {
  addClosurePeriod,
  closureOn,
  closuresBetween,
  getClosureSettings,
  removeClosurePeriod,
  saveClosureSettings,
} from '../../src/application/closures';
import {
  completeOnboarding,
  getCalendarDisplay,
  saveCalendarDisplay,
  getPersonTerm,
  getProfile,
  isOnboardingDone,
  savePersonTerm,
  saveProfile,
} from '../../src/application/settings';
import {
  applyPracticeTemplate,
  createTreatment,
  getPracticeType,
  removeTreatment,
  updateTreatment,
} from '../../src/application/treatments';
import { countPatients, getPatient, listPatients } from '../../src/data/repositories/patients';
import { listTreatments } from '../../src/data/repositories/treatments';
import { appointment, appointmentItem } from '../../src/data/schema';
import { PRACTICE_TEMPLATES } from '../../src/domain/treatments';
import { createTestDatabase } from '../support/nodeSqlite';

function context(): AppContext {
  let t = Date.parse('2026-12-11T09:00:00Z');
  const now = () => new Date((t += 1000));
  return { db: createTestDatabase().db, now, newId: makeIdGenerator(now, (n) => randomBytes(n)) };
}

describe('pazienti', () => {
  it('crea, cerca, modifica', () => {
    const ctx = context();
    const r = createPatient(ctx, {
      firstName: 'Nicolò',
      lastName: 'Rossi',
      phone: '333 000 1234',
      taxCode: 'rssmra80a01h501u',
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = getPatient(ctx.db, r.id)!;
    expect(p).toMatchObject({ phoneE164: '+393330001234', taxCode: 'RSSMRA80A01H501U' });
    expect(listPatients(ctx.db, { query: 'nicolo ros' })).toHaveLength(1);
    expect(listPatients(ctx.db, { query: '0001234' })).toHaveLength(1);
    expect(listPatients(ctx.db, { query: 'bianchi' })).toHaveLength(0);
    expect(
      updatePatient(ctx, r.id, { firstName: 'Nicolò', lastName: 'Rossi', address: 'Via Roma 1' })
        .ok,
    ).toBe(true);
    expect(getPatient(ctx.db, r.id)?.address).toBe('Via Roma 1');
  });

  it('non salva con errori e chiede conferma per i duplicati', () => {
    const ctx = context();
    expect(createPatient(ctx, { firstName: '', lastName: 'Rossi' })).toMatchObject({
      ok: false,
      reason: 'invalid',
    });
    createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' });
    const dup = createPatient(ctx, { firstName: ' mario', lastName: 'ROSSI ' });
    expect(dup).toMatchObject({ ok: false, reason: 'duplicates' });
    expect(
      createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' }, { confirmDuplicates: true }).ok,
    ).toBe(true);
    expect(countPatients(ctx.db)).toBe(2);
  });

  it('archiviazione, riattivazione e cancellazione solo senza storico', () => {
    const ctx = context();
    const a = createPatient(ctx, { firstName: 'Anna', lastName: 'Verdi' });
    const b = createPatient(ctx, { firstName: 'Bruno', lastName: 'Neri' });
    if (!a.ok || !b.ok) throw new Error('setup');
    expect(archivePatient(ctx, a.id).ok).toBe(true);
    expect(listPatients(ctx.db).map((p) => p.firstName)).toEqual(['Bruno']);
    expect(listPatients(ctx.db, { filter: 'archived' }).map((p) => p.firstName)).toEqual(['Anna']);
    unarchivePatient(ctx, a.id);
    expect(countPatients(ctx.db)).toBe(2);

    // Bruno ha un appuntamento: niente cancellazione definitiva.
    const t = createTreatment(ctx, {
      name: 'Tecar',
      kind: 'session',
      priceCents: 5000,
      durationMin: 45,
      color: 'blue-900',
    });
    if (!t.ok) throw new Error('setup');
    const now = '2026-12-11T09:00:00Z';
    ctx.db
      .insert(appointment)
      .values({
        id: 'ap',
        patientId: b.id,
        startAt: '2026-12-12T09:00:00Z',
        endAt: '2026-12-12T09:45:00Z',
        createdAt: now,
        updatedAt: now,
      })
      .run();
    ctx.db
      .insert(appointmentItem)
      .values({
        id: 'it',
        appointmentId: 'ap',
        treatmentTypeId: t.id,
        dueCents: 5000,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    expect(deletePatient(ctx, b.id)).toEqual({ ok: false, reason: 'has_history' });
    expect(archivePatient(ctx, b.id).futureAppointments).toBe(1);
    expect(deletePatient(ctx, a.id)).toEqual({ ok: true });
  });
});

describe('prestazioni', () => {
  it('crea, rifiuta duplicati, modifica', () => {
    const ctx = context();
    const r = createTreatment(ctx, {
      name: 'Tecarterapia',
      kind: 'session',
      priceCents: 5000,
      durationMin: 45,
      color: 'blue-900',
    });
    expect(r.ok).toBe(true);
    expect(
      createTreatment(ctx, {
        name: 'tecarterapia',
        kind: 'session',
        priceCents: 5000,
        durationMin: 45,
        color: 'blue-900',
      }),
    ).toEqual({
      ok: false,
      errors: ['name_duplicate'],
    });
    if (!r.ok) return;
    expect(
      updateTreatment(ctx, r.id, {
        name: 'Tecarterapia',
        kind: 'session',
        priceCents: 5500,
        durationMin: 45,
        color: 'blue-700',
      }).ok,
    ).toBe(true);
    expect(listTreatments(ctx.db)[0]).toMatchObject({ priceCents: 5500, color: 'blue-700' });
  });

  it('elimina se mai usata', () => {
    const ctx = context();
    const r = createTreatment(ctx, {
      name: 'Laser',
      kind: 'session',
      priceCents: 3500,
      durationMin: 30,
      color: 'grey-600',
    });
    if (!r.ok) throw new Error('setup');
    expect(removeTreatment(ctx, r.id)).toBe('deleted');
    expect(listTreatments(ctx.db, { includeArchived: true })).toHaveLength(0);
  });

  it('applica il modello del tipo di studio senza duplicare', () => {
    const ctx = context();
    createTreatment(ctx, {
      name: 'Tecarterapia',
      kind: 'session',
      priceCents: 6000,
      durationMin: 45,
      color: 'blue-900',
    });
    expect(applyPracticeTemplate(ctx, 'physio').added).toBe(PRACTICE_TEMPLATES.physio.length - 1);
    expect(applyPracticeTemplate(ctx, 'physio').added).toBe(0);
    expect(getPracticeType(ctx)).toBe('physio');
    expect(listTreatments(ctx.db).find((t) => t.name === 'Tecarterapia')?.priceCents).toBe(6000);
    // Modello "Altro": prezzi da compilare → prestazioni disattivate.
    applyPracticeTemplate(ctx, 'other');
    expect(
      listTreatments(ctx.db)
        .filter((t) => !t.isActive)
        .map((t) => t.priceCents),
    ).toEqual([0, 0, 0, 0]);
    // Compilando il prezzo, la prestazione "da compilare" si attiva.
    const toPrice = listTreatments(ctx.db).find((t) => t.name === 'Appuntamento online')!;
    const r = updateTreatment(ctx, toPrice.id, {
      name: toPrice.name,
      kind: 'online',
      priceCents: 4500,
      durationMin: 45,
      color: toPrice.color,
      planEligible: false,
    });
    expect(r.ok).toBe(true);
    expect(listTreatments(ctx.db).find((t) => t.id === toPrice.id)).toMatchObject({
      isActive: true,
      priceCents: 4500,
      planEligible: false,
    });
  });
});

describe('impostazioni e primo avvio', () => {
  it('profilo: nome obbligatorio, spazi tolti', () => {
    const ctx = context();
    expect(getProfile(ctx)).toEqual({ fullName: '', studioName: '', contact: '' });
    expect(saveProfile(ctx, { fullName: ' ', studioName: '', contact: '' })).toEqual({
      ok: false,
      errors: ['full_name_required'],
    });
    expect(
      saveProfile(ctx, { fullName: ' Anna Bianchi ', studioName: 'Studio Fisio', contact: '' }).ok,
    ).toBe(true);
    expect(getProfile(ctx)).toEqual({
      fullName: 'Anna Bianchi',
      studioName: 'Studio Fisio',
      contact: '',
    });
    // Il salvataggio successivo sovrascrive (upsert).
    saveProfile(ctx, { fullName: 'Anna Bianchi', studioName: '', contact: 'anna@studio.it' });
    expect(getProfile(ctx).contact).toBe('anna@studio.it');
  });

  it('termine per le persone seguite e stato del primo avvio', () => {
    const ctx = context();
    expect(getPersonTerm(ctx)).toBe('patients');
    savePersonTerm(ctx, 'clients');
    expect(getPersonTerm(ctx)).toBe('clients');
    expect(isOnboardingDone(ctx)).toBe(false);
    completeOnboarding(ctx);
    expect(isOnboardingDone(ctx)).toBe(true);
  });
});

describe('visualizzazione del calendario', () => {
  it('salva e rilegge, rifiuta valori non validi', () => {
    const ctx = context();
    expect(getCalendarDisplay(ctx).gridStep).toBe(30);
    const next = { startHour: 8, endHour: 20, hiddenDays: [6, 0, 0], gridStep: 15 as const };
    expect(saveCalendarDisplay(ctx, next)).toEqual({ ok: true });
    expect(getCalendarDisplay(ctx)).toEqual({ ...next, hiddenDays: [0, 6] });
    expect(saveCalendarDisplay(ctx, { ...next, endHour: 7 })).toEqual({
      ok: false,
      errors: ['hours_invalid'],
    });
  });
});

describe('chiusure dello studio', () => {
  it('settimanali, festivi a scelta e periodi', () => {
    const ctx = context();
    expect(getClosureSettings(ctx).weeklyClosedDays).toEqual([]);
    saveClosureSettings(ctx, {
      weeklyClosedDays: [0],
      holidays: getClosureSettings(ctx).holidays.filter((h) => h !== 'santo_stefano'),
    });
    expect(
      addClosurePeriod(ctx, { startOn: '2026-08-10', endOn: '2026-08-05', label: 'Ferie' }),
    ).toEqual({
      ok: false,
      errors: ['end_before_start'],
    });
    const ferie = addClosurePeriod(ctx, {
      startOn: '2026-08-10',
      endOn: '2026-08-21',
      label: ' Ferie ',
    });
    expect(ferie.ok).toBe(true);
    const dec = closuresBetween(ctx, '2026-12-20', '2026-12-27');
    expect([...dec.entries()].map(([d, r]) => [d, r.kind])).toEqual([
      ['2026-12-20', 'weekly'],
      ['2026-12-25', 'holiday'],
      ['2026-12-27', 'weekly'],
    ]);
    expect(closureOn(ctx, '2026-08-12')).toEqual({ kind: 'period', label: 'Ferie' });
    if (ferie.ok) removeClosurePeriod(ctx, ferie.id);
    expect(closureOn(ctx, '2026-08-12')).toBeNull();
  });
});
