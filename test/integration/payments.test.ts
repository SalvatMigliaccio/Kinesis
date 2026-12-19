import { randomBytes } from 'node:crypto';

import {
  createAppointment,
  deleteAppointment,
  updateAppointment,
} from '../../src/application/appointments';
import type { AppContext } from '../../src/application/context';
import { makeIdGenerator } from '../../src/application/context';
import { createPatient } from '../../src/application/patients';
import {
  appointmentBalance,
  deletePayment,
  markAppointmentPaid,
  openItemsForPayment,
  patientAccount,
  patientCredit,
  recordPayment,
  toCollectList,
  updatePayment,
  applyCreditToAppointment,
} from '../../src/application/payments';
import { createTreatment } from '../../src/application/treatments';
import { incomeBetween, openBalanceByPatient } from '../../src/data/repositories/payments';
import { createTestDatabase } from '../support/nodeSqlite';

function setup() {
  let t = Date.parse('2026-12-19T12:00:00Z');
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
    priceCents: 3000,
    durationMin: 30,
    color: 'blue-100',
  });
  if (!p.ok || !tecar.ok || !massage.ok) throw new Error('setup');
  const book = (startAt: string, items: { treatmentTypeId: string; dueCents: number }[]) => {
    const r = createAppointment(ctx, { patientId: p.id, startAt, durationMin: 45, items });
    if (!r.ok) throw new Error('book');
    return r.id;
  };
  return { ctx, patientId: p.id, tecarId: tecar.id, massageId: massage.id, book };
}

describe('pagamenti come registro degli incassi', () => {
  it('"Segna pagato" incassa il residuo di tutta la seduta e si annulla', () => {
    const { ctx, tecarId, massageId, book } = setup();
    const id = book('2026-12-15T08:00:00Z', [
      { treatmentTypeId: tecarId, dueCents: 5000 },
      { treatmentTypeId: massageId, dueCents: 3000 },
    ]);
    const r = markAppointmentPaid(ctx, id);
    expect(r).toMatchObject({ ok: true, amountCents: 8000, method: 'cash' });
    expect(appointmentBalance(ctx, id).residualCents).toBe(0);
    expect(markAppointmentPaid(ctx, id)).toEqual({ ok: false, reason: 'nothing_to_pay' });
    expect(incomeBetween(ctx.db, '2026-12-01', '2026-12-31')).toBe(8000);
    if (r.ok) deletePayment(ctx, r.paymentId);
    expect(appointmentBalance(ctx, id).residualCents).toBe(8000);
    expect(incomeBetween(ctx.db, '2026-12-01', '2026-12-31')).toBe(0);
  });

  it('propone l’ultimo metodo usato', () => {
    const { ctx, tecarId, book } = setup();
    const a = book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    const b = book('2026-12-11T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    markAppointmentPaid(ctx, a, 'card');
    expect(markAppointmentPaid(ctx, b)).toMatchObject({ ok: true, method: 'card' });
  });

  it('acconto, pagamento su più sedute ed eccedenza come credito', () => {
    const { ctx, patientId, tecarId, book } = setup();
    const a = book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    const b = book('2026-12-17T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    const future = book('2026-12-29T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 4500 }]);
    const [itemA] = openItemsForPayment(ctx, patientId);

    // Acconto di 20 € sulla prima seduta.
    expect(
      recordPayment(ctx, patientId, {
        amountCents: 2000,
        paidOn: '2026-12-10',
        method: 'cash',
        allocations: [{ itemId: itemA!.itemId, amountCents: 2000 }],
      }).ok,
    ).toBe(true);
    expect(appointmentBalance(ctx, a).residualCents).toBe(3000);

    // 100 € coprono il resto della prima (30), la seconda (50); 20 € restano credito.
    const open = openItemsForPayment(ctx, patientId);
    const pay = recordPayment(ctx, patientId, {
      amountCents: 10000,
      paidOn: '2026-12-18',
      method: 'bank_transfer',
      allocations: [
        { itemId: open[0]!.itemId, amountCents: 3000 },
        { itemId: open[1]!.itemId, amountCents: 5000 },
      ],
    });
    expect(pay.ok).toBe(true);
    expect(appointmentBalance(ctx, b).residualCents).toBe(0);
    expect(patientCredit(ctx, patientId)).toBe(2000);

    const account = patientAccount(ctx, patientId);
    expect(account.balance).toEqual({
      paidCents: 12000,
      toCollectCents: 4500,
      toCollectFutureCents: 4500,
      creditCents: 2000,
    });
    expect(account.payments).toHaveLength(2);

    // Usa credito sulla seduta futura: nessun nuovo incasso.
    expect(applyCreditToAppointment(ctx, future)).toBe(2000);
    expect(appointmentBalance(ctx, future).residualCents).toBe(2500);
    expect(patientCredit(ctx, patientId)).toBe(0);
    expect(incomeBetween(ctx.db, '2026-12-01', '2026-12-31')).toBe(12000);
    expect(openBalanceByPatient(ctx.db).get(patientId)).toBe(2500);
  });

  it('rifiuta ripartizioni oltre importo o residuo', () => {
    const { ctx, patientId, tecarId, book } = setup();
    book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    const [item] = openItemsForPayment(ctx, patientId);
    expect(
      recordPayment(ctx, patientId, {
        amountCents: 3000,
        paidOn: '2026-12-10',
        method: 'cash',
        allocations: [{ itemId: item!.itemId, amountCents: 6000 }],
      }),
    ).toEqual({ ok: false, errors: ['allocation_exceeds_amount', 'allocation_exceeds_due'] });
  });

  it('modifica di un pagamento: i residui escludono le sue stesse quote', () => {
    const { ctx, patientId, tecarId, book } = setup();
    const a = book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    const r = markAppointmentPaid(ctx, a);
    if (!r.ok) throw new Error();
    const [item] = openItemsForPayment(ctx, patientId, r.paymentId);
    expect(item?.allocatedCents).toBe(0);
    expect(
      updatePayment(ctx, r.paymentId, {
        amountCents: 4000,
        paidOn: '2026-12-11',
        method: 'card',
        allocations: [{ itemId: item!.itemId, amountCents: 4000 }],
      }).ok,
    ).toBe(true);
    expect(appointmentBalance(ctx, a).residualCents).toBe(1000);
  });

  it('modificare l’appuntamento non perde i pagamenti; un prezzo più basso libera credito', () => {
    const { ctx, patientId, tecarId, massageId, book } = setup();
    const a = book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    markAppointmentPaid(ctx, a);
    // Cambio d'orario e prestazione aggiunta: la tecar resta pagata.
    updateAppointment(ctx, a, {
      patientId,
      startAt: '2026-12-10T10:00:00Z',
      durationMin: 60,
      items: [
        { treatmentTypeId: tecarId, dueCents: 5000 },
        { treatmentTypeId: massageId, dueCents: 3000 },
      ],
    });
    expect(appointmentBalance(ctx, a)).toMatchObject({ paidCents: 5000, residualCents: 3000 });
    // Prezzo della tecar abbassato a 40 €: 10 € tornano credito.
    updateAppointment(ctx, a, {
      patientId,
      startAt: '2026-12-10T10:00:00Z',
      durationMin: 60,
      items: [
        { treatmentTypeId: tecarId, dueCents: 4000 },
        { treatmentTypeId: massageId, dueCents: 3000 },
      ],
    });
    expect(appointmentBalance(ctx, a)).toMatchObject({ paidCents: 4000, residualCents: 3000 });
    expect(patientCredit(ctx, patientId)).toBe(1000);
  });

  it('eliminare una seduta pagata lascia l’incasso come credito', () => {
    const { ctx, patientId, tecarId, book } = setup();
    const a = book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    markAppointmentPaid(ctx, a);
    const del = deleteAppointment(ctx, a);
    expect(del.ok && del.paidCents).toBe(5000);
    expect(patientCredit(ctx, patientId)).toBe(5000);
    expect(incomeBetween(ctx.db, '2026-12-01', '2026-12-31')).toBe(5000);
  });

  it('elenco da incassare: svolte e future, con filtro per periodo', () => {
    const { ctx, tecarId, book } = setup();
    const past = book('2026-12-10T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    book('2026-12-29T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 4500 }]);
    book('2027-01-12T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 4000 }]);
    const paid = book('2026-12-11T08:00:00Z', [{ treatmentTypeId: tecarId, dueCents: 5000 }]);
    markAppointmentPaid(ctx, paid);
    const all = toCollectList(ctx);
    expect(all).toMatchObject({ totalCents: 13500, pastCents: 5000, futureCents: 8500 });
    expect(all.patients[0]?.past.map((s) => s.appointmentId)).toEqual([past]);
    const december = toCollectList(ctx, {
      startAt: '2026-11-30T23:00:00.000Z',
      endAt: '2026-12-31T23:00:00.000Z',
    });
    expect(december.totalCents).toBe(9500);
  });
});
