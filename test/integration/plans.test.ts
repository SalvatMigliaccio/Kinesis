import { randomBytes } from 'node:crypto';

import {
  createAppointment,
  deleteAppointment,
  moveAppointment,
  setAppointmentStatus,
} from '../../src/application/appointments';
import type { AppContext } from '../../src/application/context';
import { makeIdGenerator } from '../../src/application/context';
import { createPatient } from '../../src/application/patients';
import {
  appointmentBalance,
  markAppointmentPaid,
  patientAccount,
  patientCredit,
} from '../../src/application/payments';
import {
  activeLinesForPatient,
  addSessionsToLine,
  closePlan,
  createPlan,
  deletePlanPayment,
  futureSessionsOfPlan,
  generateAppointments,
  itemsPlanInfo,
  planDetail,
  previewGeneration,
  recordPlanPayment,
  planChanges,
  renewPlan,
  reopenPlan,
  updatePlanLine,
} from '../../src/application/plans';
import { createTreatment } from '../../src/application/treatments';
import { listPatientAppointments } from '../../src/data/repositories/appointments';
import type { PlanInput } from '../../src/domain/plans';
import { createTestDatabase } from '../support/nodeSqlite';

function setup() {
  let t = Date.parse('2027-01-08T12:00:00Z');
  const now = () => new Date(t);
  const ctx: AppContext = {
    db: createTestDatabase().db,
    now,
    newId: makeIdGenerator(
      () => new Date((t += 1)),
      (n) => randomBytes(n),
    ),
  };
  const p = createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' });
  const valutazione = createTreatment(ctx, {
    name: 'Prima valutazione',
    kind: 'visit',
    priceCents: 6000,
    durationMin: 45,
    color: 'blue-900',
  });
  const tecar = createTreatment(ctx, {
    name: 'Tecarterapia',
    kind: 'session',
    priceCents: 5000,
    durationMin: 45,
    color: 'blue-700',
  });
  if (!p.ok || !valutazione.ok || !tecar.ok) throw new Error('setup');
  const plan = (mode: PlanInput['paymentMode'], extra: Partial<PlanInput> = {}) => {
    const r = createPlan(ctx, p.id, {
      title: 'Spalla dx',
      startOn: '2027-01-11',
      weeklyFrequency: 2,
      paymentMode: mode,
      lines: [
        {
          treatmentTypeId: valutazione.id,
          sessionsCount: 1,
          agreedPriceCents: 6000,
          durationMin: 45,
        },
        { treatmentTypeId: tecar.id, sessionsCount: 3, agreedPriceCents: 4000, durationMin: 30 },
      ],
      ...extra,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.id;
  };
  // Lunedì e giovedì alle 9 (ora italiana).
  const slots = [
    { weekday: 1, time: '09:00' },
    { weekday: 4, time: '09:00' },
  ];
  const generate = (planId: string, limit?: number) => {
    const preview = previewGeneration(ctx, planId, {
      fromOn: '2027-01-11',
      slots,
      ...(limit ? { limit } : {}),
    });
    const r = generateAppointments(ctx, planId, preview, slots);
    if (!r.ok) throw new Error(r.reason);
    return preview;
  };
  return { ctx, patientId: p.id, plan, generate };
}

describe('percorsi', () => {
  it('genera le sedute in ordine di riga, con prezzo concordato e numerazione', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('per_session');
    const preview = generate(id);
    expect(preview.map((s) => [s.date, s.treatmentName, s.dueCents])).toEqual([
      ['2027-01-11', 'Prima valutazione', 6000],
      ['2027-01-14', 'Tecarterapia', 4000],
      ['2027-01-18', 'Tecarterapia', 4000],
      ['2027-01-21', 'Tecarterapia', 4000],
    ]);
    // Le 9 italiane d'inverno sono le 8 UTC.
    expect(preview[0]!.startAt).toBe('2027-01-11T08:00:00.000Z');
    const detail = planDetail(ctx, id)!;
    expect(detail.totalCents).toBe(18000);
    expect(detail.progress).toMatchObject({ booked: 4, done: 0, toBook: 0, fullyBooked: true });
    expect(detail.savedSlots).toHaveLength(2);
    // Una seconda generazione non crea nulla: tutto prenotato.
    expect(previewGeneration(ctx, id, { fromOn: '2027-01-11', slots: detail.savedSlots })).toEqual(
      [],
    );
    const appts = listPatientAppointments(ctx.db, patientId);
    const third = appts.find((a) => a.startAt === '2027-01-18T08:00:00.000Z')!;
    expect(itemsPlanInfo(ctx, third.items).get(third.items[0]!.id)).toMatchObject({
      title: 'Spalla dx',
      number: 2,
      of: 3,
    });
  });

  it('a seduta: "Segna pagato" funziona sulle sedute del percorso', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('per_session');
    generate(id);
    const first = listPatientAppointments(ctx.db, patientId).at(-1)!;
    expect(markAppointmentPaid(ctx, first.id)).toMatchObject({ ok: true, amountCents: 6000 });
    expect(planDetail(ctx, id)!.paidCents).toBe(6000);
  });

  it('anticipato: il pagamento copre le sedute in ordine di data e si riadatta', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('upfront');
    generate(id, 3); // valutazione + 2 tecar
    expect(
      recordPlanPayment(ctx, id, { amountCents: 10000, paidOn: '2027-01-08', method: 'card' }).ok,
    ).toBe(true);
    const appts = () =>
      listPatientAppointments(ctx.db, patientId).sort((a, b) => (a.startAt < b.startAt ? -1 : 1));
    const [valut, tecar1, tecar2] = appts();
    // 100 € coprono valutazione (60) e la prima tecar (40).
    expect(appointmentBalance(ctx, valut!.id).residualCents).toBe(0);
    expect(appointmentBalance(ctx, tecar1!.id).residualCents).toBe(0);
    expect(appointmentBalance(ctx, tecar2!.id).residualCents).toBe(4000);
    // Le sedute di un percorso anticipato non si pagano dalla seduta.
    expect(markAppointmentPaid(ctx, tecar2!.id)).toEqual({ ok: false, reason: 'nothing_to_pay' });
    expect(patientAccount(ctx, patientId).balance.toCollectCents).toBe(0);

    // Spostare la prima tecar dopo la seconda: la copertura segue l'ordine di data.
    moveAppointment(ctx, tecar1!.id, '2027-01-25T08:00:00Z', '2027-01-25T08:30:00Z');
    expect(appointmentBalance(ctx, tecar2!.id).residualCents).toBe(0);
    expect(appointmentBalance(ctx, tecar1!.id).residualCents).toBe(4000);

    // Eliminare una seduta coperta: la quota torna disponibile e copre la successiva.
    deleteAppointment(ctx, tecar2!.id);
    expect(appointmentBalance(ctx, tecar1!.id).residualCents).toBe(0);
    expect(planDetail(ctx, id)!.availableCents).toBe(0);

    // Generare le successive: il disponibile resta zero, la nuova seduta è scoperta.
    generate(id);
    const detail = planDetail(ctx, id)!;
    expect(detail.paidCents).toBe(10000);
    expect(detail.progress.booked).toBe(4);

    // Eliminare il pagamento: tutte le sedute tornano scoperte.
    deletePlanPayment(ctx, detail.payments[0]!.id);
    expect(appts().every((a) => appointmentBalance(ctx, a.id).paidCents === 0)).toBe(true);
  });

  it('a rate: stato delle rate in base a quanto versato', () => {
    const { ctx, plan } = setup();
    const id = plan('installments', {
      installments: [
        { dueOn: '2027-01-01', amountCents: 9000 },
        { dueOn: '2027-02-01', amountCents: 9000 },
      ],
    });
    let d = planDetail(ctx, id)!;
    expect(d.installments.map((i) => i.state)).toEqual(['overdue', 'due']);
    expect(d.installmentsOpen).toEqual({ overdue: 9000, future: 9000 });
    expect(d.nextInstallment?.number).toBe(1);
    recordPlanPayment(ctx, id, { amountCents: 9000, paidOn: '2027-01-08' });
    d = planDetail(ctx, id)!;
    expect(d.installments.map((i) => i.state)).toEqual(['paid', 'due']);
    // Senza sedute in calendario il versato resta disponibile sul percorso.
    expect(d.availableCents).toBe(9000);
  });

  it('avanzamento con sedute svolte', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('per_session');
    generate(id);
    const appts = listPatientAppointments(ctx.db, patientId);
    setAppointmentStatus(ctx, appts.at(-1)!.id, 'done');
    expect(planDetail(ctx, id)!.progress).toMatchObject({ done: 1, booked: 3, completed: false });
  });

  it('associazione manuale: la seduta conta nel percorso e la riga piena si allunga', () => {
    const { ctx, patientId, plan } = setup();
    const id = plan('per_session');
    const lines = activeLinesForPatient(ctx, patientId);
    expect(lines.map((l) => [l.treatmentName, l.used, l.sessionsCount])).toEqual([
      ['Prima valutazione', 0, 1],
      ['Tecarterapia', 0, 3],
    ]);
    const book = (startAt: string, line: (typeof lines)[number]) =>
      createAppointment(ctx, {
        patientId,
        startAt,
        durationMin: line.durationMin,
        items: [
          {
            treatmentTypeId: line.treatmentTypeId,
            dueCents: line.agreedPriceCents,
            planLineId: line.lineId,
          },
        ],
      });
    expect(book('2027-01-11T08:00:00Z', lines[0]!).ok).toBe(true);
    // Una seconda valutazione: la riga (1 seduta) passa a 2.
    const second = book('2027-01-12T08:00:00Z', lines[0]!);
    expect(second.ok).toBe(true);
    const d = planDetail(ctx, id)!;
    expect(d.lines[0]!.sessionsCount).toBe(2);
    expect(d.progress.booked).toBe(2);
    if (second.ok) {
      const appt = listPatientAppointments(ctx.db, patientId).find((a) => a.id === second.id)!;
      expect(itemsPlanInfo(ctx, appt.items).get(appt.items[0]!.id)).toMatchObject({
        number: 2,
        of: 2,
      });
    }
    // Una riga di un altro paziente o di un'altra prestazione non si può usare.
    expect(
      createAppointment(ctx, {
        patientId,
        startAt: '2027-01-13T08:00:00Z',
        durationMin: 30,
        items: [
          {
            treatmentTypeId: lines[1]!.treatmentTypeId,
            dueCents: 4000,
            planLineId: lines[0]!.lineId,
          },
        ],
      }),
    ).toEqual({ ok: false, errors: ['plan_line_invalid'] });
  });

  it('a ciclo finito: "Aggiungi sedute" e "Nuovo ciclo"', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('installments', {
      installments: [
        { dueOn: '2027-01-11', amountCents: 9000 },
        { dueOn: '2027-02-11', amountCents: 9000 },
      ],
    });
    generate(id);
    const tecar = planDetail(ctx, id)!.lines[1]!;
    expect(addSessionsToLine(ctx, tecar.id, 5)).toBe(true);
    expect(planDetail(ctx, id)!.lines[1]!.sessionsCount).toBe(8);
    expect(planDetail(ctx, id)!.progress.toBook).toBe(5);

    const renewed = renewPlan(ctx, id, '2027-03-01');
    expect(renewed.ok).toBe(true);
    if (!renewed.ok) return;
    const next = planDetail(ctx, renewed.id)!;
    expect(next.plan).toMatchObject({
      title: 'Spalla dx',
      paymentMode: 'installments',
      startOn: '2027-03-01',
    });
    expect(next.lines.map((l) => [l.treatmentName, l.sessionsCount, l.agreedPriceCents])).toEqual([
      ['Prima valutazione', 1, 6000],
      ['Tecarterapia', 8, 4000],
    ]);
    expect(next.installments.map((i) => i.dueOn)).toEqual(['2027-03-01', '2027-04-01']);
    expect(next.savedSlots).toHaveLength(2);
    expect(activeLinesForPatient(ctx, patientId)).toHaveLength(4);
  });
});

describe('chiusura dei percorsi', () => {
  it('interrompere elimina le sedute future, annulla le rate e lascia credito', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('upfront');
    generate(id);
    recordPlanPayment(ctx, id, { amountCents: 18000, paidOn: '2027-01-08' });
    expect(futureSessionsOfPlan(ctx, id)).toBe(4);
    // Una seduta svolta (la valutazione), le altre future.
    const sorted = listPatientAppointments(ctx.db, patientId).sort((a, b) =>
      a.startAt < b.startAt ? -1 : 1,
    );
    setAppointmentStatus(ctx, sorted[0]!.id, 'done');
    // "Adesso" è l'8 gennaio: tutte e 4 le sedute sono future; la svolta non è programmata.
    const r = closePlan(ctx, id, 'interrupted');
    expect(r).toMatchObject({ ok: true, deletedSessions: 3 });
    // Resta pagata solo la valutazione (60 €): 120 € diventano credito del paziente.
    expect(patientCredit(ctx, patientId)).toBe(12000);
    expect(planDetail(ctx, id)!.plan.status).toBe('interrupted');
    expect(activeLinesForPatient(ctx, patientId)).toHaveLength(0);
    // Riaprendo, il disponibile torna sul percorso.
    expect(reopenPlan(ctx, id)).toBe(true);
    expect(patientCredit(ctx, patientId)).toBe(0);
  });

  it('concludere un percorso a rate annulla le rate non scadute', () => {
    const { ctx, plan } = setup();
    const id = plan('installments', {
      installments: [
        { dueOn: '2027-01-01', amountCents: 9000 },
        { dueOn: '2027-02-01', amountCents: 9000 },
      ],
    });
    expect(closePlan(ctx, id, 'completed')).toMatchObject({ ok: true, cancelledInstallments: 1 });
    expect(planDetail(ctx, id)!.installments.map((i) => i.dueOn)).toEqual(['2027-01-01']);
    expect(closePlan(ctx, id, 'completed')).toEqual({ ok: false, reason: 'not_active' });
  });

  it('modifica di una riga: minimo le sedute usate, prezzo sulle future non pagate, storico', () => {
    const { ctx, patientId, plan, generate } = setup();
    const id = plan('per_session');
    generate(id);
    const tecar = planDetail(ctx, id)!.lines[1]!;
    expect(
      updatePlanLine(ctx, tecar.id, {
        sessionsCount: 2,
        agreedPriceCents: 4000,
        applyToFutureUnpaid: false,
      }),
    ).toEqual({
      ok: false,
      reason: 'below_used',
    });
    // Una tecar pagata: il nuovo prezzo vale solo per le altre due future.
    const tecarAppts = listPatientAppointments(ctx.db, patientId)
      .filter((a) => a.items[0]!.planLineId === tecar.id)
      .sort((a, b) => (a.startAt < b.startAt ? -1 : 1));
    markAppointmentPaid(ctx, tecarAppts[0]!.id);
    expect(
      updatePlanLine(ctx, tecar.id, {
        sessionsCount: 5,
        agreedPriceCents: 3500,
        applyToFutureUnpaid: true,
      }),
    ).toEqual({
      ok: true,
      repricedSessions: 2,
    });
    const after = listPatientAppointments(ctx.db, patientId).filter(
      (a) => a.items[0]!.planLineId === tecar.id,
    );
    expect(after.map((a) => a.items[0]!.dueCents).sort()).toEqual([3500, 3500, 4000]);
    const d = planDetail(ctx, id)!;
    expect([d.lines[1]!.sessionsCount, d.lines[1]!.agreedPriceCents]).toEqual([5, 3500]);
    expect(
      planChanges(ctx, id)
        .map((c) => c.field)
        .sort(),
    ).toEqual(['agreed_price_cents', 'sessions_count']);
  });
});
