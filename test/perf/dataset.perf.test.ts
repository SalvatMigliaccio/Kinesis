/**
 * Prestazioni con l'archivio di 5 anni (RNF-PERF, DoD di M8): 2.000 pazienti, ~10.000 appuntamenti
 * con voci e pagamenti, 150 percorsi, 2.000 documenti. Misura le letture delle schermate.
 * Gira solo con `PERF=1` (es. `PERF=1 npx jest test/perf`): il caricamento dei dati richiede tempo.
 * Su Node i tempi sono più bassi che sul tablet: il budget usato qui è un quarto di quello dei
 * requisiti, per lasciare margine al dispositivo.
 */
import { randomBytes } from 'node:crypto';

import { makeIdGenerator, type AppContext } from '../../src/application/context';
import {
  createPlan,
  generateAppointments,
  previewGeneration,
  recordPlanPayment,
  activeLinesForPatient,
  patientPlans,
  planDetails,
} from '../../src/application/plans';
import { patientAccount, toCollectList } from '../../src/application/payments';
import { incomeExportFile, incomeExportPreview, periodReport } from '../../src/application/reports';
import { upcomingReminders } from '../../src/application/reminders';
import {
  listAppointmentsBetween,
  listPatientAppointments,
  nextAppointment,
} from '../../src/data/repositories/appointments';
import { countDocuments, listDocuments } from '../../src/data/repositories/documents';
import { listPatients, listRecentPatients } from '../../src/data/repositories/patients';
import {
  appointment,
  appointmentItem,
  document,
  documentFile,
  patient,
  payment,
  paymentAllocation,
  treatmentType,
} from '../../src/data/schema';
import { buildSearchKey } from '../../src/domain/patients';
import { localToInstant, periodContaining } from '../../src/domain/time';
import { createTestDatabase } from '../support/nodeSqlite';
import { openSessionRows } from '../../src/data/repositories/payments';
import { activePrepaidPlans } from '../../src/data/repositories/plans';

const run = process.env.PERF === '1' ? describe : describe.skip;

/** Generatore deterministico (mulberry32): stessi dati a ogni esecuzione. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  'Mario',
  'Laura',
  'Giulia',
  'Marco',
  'Anna',
  'Luca',
  'Sara',
  'Paolo',
  'Elena',
  'Andrea',
  'Chiara',
  'Francesco',
];
const LAST = [
  'Rossi',
  'Bianchi',
  'Esposito',
  'Russo',
  'Romano',
  'Colombo',
  'Ricci',
  'Marino',
  'Greco',
  'Bruno',
  'Gallo',
  'Conti',
  'De Luca',
  'Mancini',
  'Costa',
];

run('prestazioni con 5 anni di dati', () => {
  const now = '2026-12-22T10:00:00.000Z';
  let t = Date.parse(now);
  const ctx: AppContext = {
    db: createTestDatabase().db,
    now: () => new Date(now),
    newId: makeIdGenerator(
      () => new Date((t += 1)),
      (n) => randomBytes(n),
    ),
  };
  const id = () => ctx.newId();
  const random = rng(42);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const patientIds: string[] = [];
  const treatments: { id: string; price: number }[] = [];
  const stamps = { createdAt: now, updatedAt: now };

  beforeAll(() => {
    const started = Date.now();
    const db = ctx.db;
    db.transaction((tx) => {
      for (const [i, name] of [
        'Valutazione',
        'Tecarterapia',
        'Massoterapia',
        'Rieducazione',
        'Laser',
      ].entries()) {
        const row = {
          id: id(),
          name,
          kind: 'session' as const,
          priceCents: 4000 + i * 500,
          usualDurationMin: 45,
          color: 'blue-700',
          sortOrder: i,
          ...stamps,
        };
        tx.insert(treatmentType).values(row).run();
        treatments.push({ id: row.id, price: row.priceCents });
      }
      for (let i = 0; i < 2000; i++) {
        const firstName = pick(FIRST);
        const lastName = `${pick(LAST)}${i % 7 === 0 ? '' : ` ${i}`}`;
        const row = {
          id: id(),
          firstName,
          lastName,
          phoneE164: `+39333${String(1000000 + i)}`,
          searchKey: buildSearchKey({
            firstName,
            lastName,
            phoneE164: `+39333${String(1000000 + i)}`,
          }),
          lastUsedAt: i < 50 ? now : null,
          archivedAt: i % 10 === 9 ? now : null,
          ...stamps,
        };
        tx.insert(patient).values(row).run();
        patientIds.push(row.id);
      }
      // ~8 sedute per giorno lavorativo dal 2022 a fine gennaio 2027 (le future non svolte).
      const day = new Date(Date.UTC(2022, 0, 3));
      const end = Date.UTC(2027, 0, 31);
      let appointments = 0;
      while (day.getTime() < end) {
        const weekday = day.getUTCDay();
        const date = day.toISOString().slice(0, 10);
        if (weekday !== 0 && weekday !== 6)
          for (let s = 0; s < 8; s++) {
            const startAt = localToInstant(date, `${String(8 + s).padStart(2, '0')}:00`);
            const done = startAt < now;
            const tr = pick(treatments);
            const patientId = patientIds[Math.floor(Math.pow(random(), 2) * patientIds.length)]!;
            const appt = {
              id: id(),
              patientId,
              startAt,
              endAt: new Date(Date.parse(startAt) + 45 * 60000).toISOString(),
              status: done ? ('done' as const) : ('scheduled' as const),
              ...stamps,
            };
            tx.insert(appointment).values(appt).run();
            const item = {
              id: id(),
              appointmentId: appt.id,
              treatmentTypeId: tr.id,
              dueCents: tr.price,
              ...stamps,
            };
            tx.insert(appointmentItem).values(item).run();
            appointments++;
            // Pagate quasi tutte le sedute svolte, qualche giorno dopo.
            if (done && random() < 0.95) {
              const paidOn = new Date(Date.parse(startAt) + Math.floor(random() * 4) * 86400000)
                .toISOString()
                .slice(0, 10);
              const pay = {
                id: id(),
                patientId,
                amountCents: tr.price,
                paidOn: paidOn > now.slice(0, 10) ? now.slice(0, 10) : paidOn,
                method: pick(['cash', 'card', 'bank_transfer'] as const),
                ...stamps,
              };
              tx.insert(payment).values(pay).run();
              tx.insert(paymentAllocation)
                .values({
                  id: id(),
                  paymentId: pay.id,
                  appointmentItemId: item.id,
                  amountCents: tr.price,
                  ...stamps,
                })
                .run();
            }
          }
        day.setUTCDate(day.getUTCDate() + 1);
      }
      expect(appointments).toBeGreaterThan(10_000);
      // 2.000 documenti con un file ciascuno (solo le righe: i file cifrati non servono qui).
      for (let i = 0; i < 2000; i++) {
        const doc = {
          id: id(),
          patientId: patientIds[i % 400]!,
          kind: pick(['report', 'image', 'prescription', 'consent'] as const),
          title: `Documento ${i}`,
          documentOn: `202${2 + (i % 5)}-0${1 + (i % 9)}-15`,
          filesCount: 1,
          totalSizeBytes: 500_000,
          source: 'file' as const,
          ...stamps,
        };
        tx.insert(document).values(doc).run();
        tx.insert(documentFile)
          .values({
            id: id(),
            documentId: doc.id,
            position: 0,
            mimeType: 'application/pdf',
            sizeBytes: 500_000,
            pageCount: 2,
            vaultFile: randomBytes(16).toString('hex'),
            contentKey: 'k',
            contentNonce: 'n',
            contentSha256: 's',
            ...stamps,
          })
          .run();
      }
    });
    // 150 percorsi con le sedute generate e l'anticipo, tramite le funzioni dell'app.
    for (let i = 0; i < 150; i++) {
      const plan = createPlan(ctx, patientIds[i]!, {
        title: `Percorso ${i}`,
        startOn: '2026-11-02',
        weeklyFrequency: 2,
        paymentMode: i % 2 ? 'upfront' : 'per_session',
        lines: [
          {
            treatmentTypeId: treatments[1]!.id,
            sessionsCount: 10,
            agreedPriceCents: 4000,
            durationMin: 45,
          },
        ],
      });
      if (!plan.ok) throw new Error('plan');
      const slots = [
        { weekday: 2, time: '19:00' },
        { weekday: 4, time: '19:00' },
      ];
      generateAppointments(
        ctx,
        plan.id,
        previewGeneration(ctx, plan.id, { fromOn: '2026-11-02', slots }),
        slots,
      );
      if (i % 2)
        recordPlanPayment(ctx, plan.id, {
          amountCents: 20000,
          paidOn: '2026-11-02',
          method: 'card',
        });
    }

    console.log(`Dati caricati in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  }, 600_000);

  /** Mediana di 5 esecuzioni (dopo una di riscaldamento), in ms. */
  function measure(fn: () => unknown): number {
    fn();
    const times = Array.from({ length: 5 }, () => {
      const s = performance.now();
      fn();
      return performance.now() - s;
    }).sort((a, b) => a - b);
    return times[2]!;
  }

  it('letture delle schermate entro il budget', () => {
    const busy = patientIds[0]!;
    const week = periodContaining('week', '2026-12-22');
    const cases: [string, number, () => unknown][] = [
      // [descrizione, budget del requisito in ms, lettura]
      [
        'Settimana del calendario (RNF-PERF-02)',
        300,
        () => listAppointmentsBetween(ctx.db, week.startAt, week.endAt),
      ],
      ['Prossimo appuntamento (Home)', 300, () => nextAppointment(ctx.db, now)],
      ['Promemoria di domani (Home)', 300, () => upcomingReminders(ctx)],
      ['Ricerca paziente "ros" (RNF-PERF-03)', 100, () => listPatients(ctx.db, { query: 'ros' })],
      ['Ricerca paziente "mario ro"', 100, () => listPatients(ctx.db, { query: 'mario ro' })],
      ['Elenco pazienti completo', 300, () => listPatients(ctx.db)],
      ['Pazienti recenti', 100, () => listRecentPatients(ctx.db)],
      ['Scheda: appuntamenti del paziente', 300, () => listPatientAppointments(ctx.db, busy)],
      ['Scheda: conto del paziente', 300, () => patientAccount(ctx, busy)],
      ['Scheda: percorsi del paziente', 300, () => patientPlans(ctx, busy)],
      ['Nuovo appuntamento: percorsi attivi', 300, () => activeLinesForPatient(ctx, busy)],
      ['Cartella: elenco documenti', 500, () => listDocuments(ctx.db, patientIds[0]!)],
      ['Cartella: conteggio documenti', 100, () => countDocuments(ctx.db, patientIds[0]!)],
      ['Da incassare (tutti)', 1000, () => toCollectList(ctx)],
      ['  di cui: sedute non pagate', 1000, () => openSessionRows(ctx.db)],
      [
        '  di cui: percorsi anticipati e a rate',
        1000,
        () =>
          planDetails(
            ctx,
            activePrepaidPlans(ctx.db).map((p) => p.planId),
          ),
      ],
      ['Resoconto mensile', 1000, () => periodReport(ctx, periodContaining('month', '2026-11-15'))],
      [
        'Resoconto trimestrale (RNF-PERF-04)',
        1000,
        () => periodReport(ctx, periodContaining('quarter', '2026-11-15')),
      ],
      [
        'Resoconto annuale (RNF-PERF-04)',
        1000,
        () => periodReport(ctx, periodContaining('year', '2026-06-15')),
      ],
      [
        'Resoconto annuale di un paziente',
        1000,
        () => periodReport(ctx, periodContaining('year', '2026-06-15'), busy),
      ],
      [
        'Export: dati di un anno (anteprima)',
        1000,
        () => incomeExportPreview(ctx, periodContaining('year', '2026-06-15'), null),
      ],
      [
        'Export Excel di un anno',
        1000,
        () => incomeExportFile(ctx, periodContaining('year', '2026-06-15'), null, 'xlsx'),
      ],
      [
        'Export PDF di un anno',
        1000,
        () => incomeExportFile(ctx, periodContaining('year', '2026-06-15'), null, 'pdf'),
      ],
    ];
    const results = cases.map(([name, budget, fn]) => ({ name, budget, ms: measure(fn) }));

    console.log(
      results
        .map(
          (r) =>
            `${r.ms <= r.budget / 4 ? 'OK ' : 'LENTO'} ${r.ms.toFixed(1).padStart(8)} ms  (budget ${r.budget} ms)  ${r.name}`,
        )
        .join('\n'),
    );
    for (const r of results)
      expect({ name: r.name, ok: r.ms <= r.budget / 4 }).toEqual({ name: r.name, ok: true });
  });
});
