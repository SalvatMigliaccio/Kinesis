import { randomBytes } from 'node:crypto';
import { strFromU8, unzipSync } from 'fflate';

import { createAppointment, setAppointmentStatus } from '../../src/application/appointments';
import { makeIdGenerator, type AppContext } from '../../src/application/context';
import { createPatient } from '../../src/application/patients';
import { markAppointmentPaid } from '../../src/application/payments';
import {
  createPlan,
  generateAppointments,
  previewGeneration,
  recordPlanPayment,
} from '../../src/application/plans';
import { incomeExportFile, periodReport } from '../../src/application/reports';
import { createTreatment } from '../../src/application/treatments';
import { periodContaining } from '../../src/domain/time';
import { createTestDatabase } from '../support/nodeSqlite';

function setup() {
  let t = Date.parse('2027-03-20T10:00:00Z');
  const ctx: AppContext = {
    db: createTestDatabase().db,
    now: () => new Date(t),
    newId: makeIdGenerator(
      () => new Date((t += 1)),
      (n) => randomBytes(n),
    ),
  };
  const p = createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' });
  const tr = createTreatment(ctx, {
    name: 'Tecarterapia',
    kind: 'session',
    priceCents: 5000,
    durationMin: 30,
    color: 'blue-700',
  });
  if (!p.ok || !tr.ok) throw new Error('setup');
  const visit = (startAt: string, paidOn?: string) => {
    const r = createAppointment(ctx, {
      patientId: p.id,
      startAt,
      durationMin: 30,
      items: [{ treatmentTypeId: tr.id, dueCents: 5000 }],
    });
    if (!r.ok) throw new Error('visit');
    setAppointmentStatus(ctx, r.id, 'done');
    if (paidOn) {
      const before = ctx.now;
      ctx.now = () => new Date(`${paidOn}T10:00:00Z`);
      markAppointmentPaid(ctx, r.id, 'card');
      ctx.now = before;
    }
    return r.id;
  };
  return { ctx, patientId: p.id, treatmentId: tr.id, visit };
}

describe('resoconti sul database', () => {
  it('confini di mese e trimestre con il cambio dell’ora legale', () => {
    const { ctx, visit } = setup();
    // 31 marzo 23:30 ora italiana (CEST, +2) = 21:30 UTC: ancora marzo e T1.
    visit('2027-03-31T21:30:00Z', '2027-03-31');
    // 1 aprile 00:30 ora italiana = 31 marzo 22:30 UTC: già aprile e T2.
    visit('2027-03-31T22:30:00Z', '2027-04-01');
    // Domenica del cambio (28 marzo): seduta alle 03:30 ora legale = 01:30 UTC.
    visit('2027-03-28T01:30:00Z');
    // 31 ottobre (fine dell'ora legale) 23:30 ora solare = 22:30 UTC: ancora ottobre.
    visit('2027-10-31T22:30:00Z');
    // 1 novembre 00:30 ora solare = 31 ottobre 23:30 UTC: novembre.
    visit('2027-10-31T23:30:00Z');
    const march = periodReport(ctx, periodContaining('month', '2027-03-15'));
    expect([march.visits, march.incomeCents]).toEqual([2, 5000]);
    const april = periodReport(ctx, periodContaining('month', '2027-04-15'));
    expect([april.visits, april.incomeCents]).toEqual([1, 5000]);
    expect(periodReport(ctx, periodContaining('quarter', '2027-02-01')).visits).toBe(2);
    expect(periodReport(ctx, periodContaining('month', '2027-10-15')).visits).toBe(1);
    expect(periodReport(ctx, periodContaining('month', '2027-11-15')).visits).toBe(1);
    // Confronto: aprile rispetto a marzo.
    expect(april.previous).toMatchObject({ incomeCents: 5000, visits: 2 });
  });

  it('un anticipo versato a marzo per sedute di aprile conta nel T1 (criterio di cassa)', () => {
    const { ctx, patientId, treatmentId } = setup();
    const plan = createPlan(ctx, patientId, {
      title: 'Spalla',
      startOn: '2027-04-05',
      weeklyFrequency: 1,
      paymentMode: 'upfront',
      lines: [
        { treatmentTypeId: treatmentId, sessionsCount: 2, agreedPriceCents: 4000, durationMin: 30 },
      ],
    });
    if (!plan.ok) throw new Error('plan');
    const slots = [{ weekday: 1, time: '09:00' }];
    generateAppointments(
      ctx,
      plan.id,
      previewGeneration(ctx, plan.id, { fromOn: '2027-04-05', slots }),
      slots,
    );
    recordPlanPayment(ctx, plan.id, { amountCents: 8000, paidOn: '2027-03-25', method: 'cash' });
    const q1 = periodReport(ctx, periodContaining('quarter', '2027-01-15'));
    const q2 = periodReport(ctx, periodContaining('quarter', '2027-04-15'));
    expect([q1.incomeCents, q1.visits]).toEqual([8000, 0]);
    expect([q2.incomeCents, q2.toCollectCents]).toEqual([0, 0]);
    expect(q1.byMethod.find((m) => m.method === 'cash')!.share).toBe(1);
  });

  it('filtro per paziente e file esportati', () => {
    const { ctx, patientId, visit } = setup();
    visit('2027-03-02T09:00:00Z', '2027-03-02');
    visit('2027-03-09T09:00:00Z', '2027-03-09');
    const other = createPatient(ctx, { firstName: 'Laura', lastName: 'Bianchi' });
    if (!other.ok) throw new Error('other');
    const period = periodContaining('month', '2027-03-15');
    const mine = periodReport(ctx, period, patientId);
    expect([mine.incomeCents, mine.patientPayments?.length]).toEqual([10000, 2]);
    expect(periodReport(ctx, period, other.id).incomeCents).toBe(0);

    const xlsx = incomeExportFile(ctx, period, null, 'xlsx');
    expect(xlsx.fileName).toBe('incassi_marzo-2027.xlsx');
    const files = unzipSync(xlsx.bytes);
    const workbook = strFromU8(files['xl/workbook.xml']!);
    expect(workbook).toContain('name="Riepilogo"');
    expect(workbook).toContain('name="Incassi"');
    expect(workbook).toContain('name="Per paziente"');
    const summary = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(summary).toContain('<t xml:space="preserve">Rossi Mario</t>');
    expect(summary).toContain('<v>100.00</v>');
    expect(files['xl/charts/chart1.xml']).toBeDefined();
    const detail = strFromU8(files['xl/worksheets/sheet2.xml']!);
    expect(detail).toContain('<t xml:space="preserve">Tecarterapia</t>');
    expect(detail).toContain('<v>50.00</v>');
    // 02/03/2027 10:00 a Roma: data e ora come valori di Excel.
    expect(detail).toContain(`<v>${Date.UTC(2027, 2, 2) / 86_400_000 + 25_569}</v>`);
    expect(detail).toContain(`<v>${600 / 1440}</v>`);
    expect(detail).toContain('SUBTOTAL(109,G2:G3)');
    const perPatient = strFromU8(files['xl/worksheets/sheet3.xml']!);
    expect(perPatient).toContain('Totale Rossi Mario');
    expect(perPatient).toContain('outlineLevel="1"');

    const pdf = incomeExportFile(ctx, period, patientId, 'pdf');
    expect(pdf.fileName).toBe('incassi_marzo-2027_rossi-mario.pdf');
    const text = new TextDecoder('latin1').decode(pdf.bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 1');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const csv = new TextDecoder().decode(incomeExportFile(ctx, period, null, 'csv').bytes);
    expect(csv).toContain('Totale marzo 2027;;;;;;100,00');
    expect(csv).toContain('02/03/2027;Rossi Mario;Tecarterapia;02/03/2027;10:00;Carta (POS);50,00');
  });
});
