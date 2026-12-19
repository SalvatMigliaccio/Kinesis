import { randomBytes } from 'node:crypto';

import {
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
} from '../../src/application/payments';
import {
  createPlan,
  deletePlanPayment,
  generateAppointments,
  itemsPlanInfo,
  planDetail,
  previewGeneration,
  recordPlanPayment,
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
});
