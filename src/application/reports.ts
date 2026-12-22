/**
 * Resoconti ed esportazione degli incassi (RF-REP-01…06, 10, 11). Solo letture: l'app registra
 * gli incassi ricevuti, non ne elabora (C-11).
 */
import { getPatient } from '../data/repositories/patients';
import { listPatientPayments } from '../data/repositories/payments';
import {
  allocationsOfPayments,
  doneVisitsBetween,
  paymentsBetween,
} from '../data/repositories/reports';
import {
  buildIncomeExport,
  incomeCsv,
  type ExportAllocation,
  type IncomeExport,
} from '../domain/incomeExport';
import {
  buildReport,
  signedAmount,
  type PeriodReport,
  type ReportPayment,
} from '../domain/reports';
import {
  formatItalianDate,
  instantToLocalDate,
  samePeriodLastYear,
  shiftPeriod,
  type Period,
} from '../domain/time';
import { buildPdf } from '../infra/export/pdf';
import type { AppContext } from './context';
import { incomePdfRows, incomeWorkbook } from './incomeWorkbook';
import { toCollectList } from './payments';
import { getProfile } from './settings';

function payments(ctx: AppContext, period: Period, patientId?: string): ReportPayment[] {
  return paymentsBetween(ctx.db, period.startOn, period.endOn, patientId);
}

/** Incassato e visite di un periodo, per i confronti. */
function totals(ctx: AppContext, period: Period, patientId?: string) {
  return {
    period,
    incomeCents: payments(ctx, period, patientId).reduce((n, p) => n + signedAmount(p), 0),
    visits: doneVisitsBetween(ctx.db, period.startAt, period.endAt, patientId).length,
  };
}

export interface ReportView extends PeriodReport {
  previous: ReturnType<typeof totals>;
  /** Stesso periodo dell'anno prima: per mese, trimestre e anno. */
  lastYear: ReturnType<typeof totals> | null;
  /** Con un paziente scelto: i suoi pagamenti del periodo, con le prestazioni coperte. */
  patientPayments: ReturnType<typeof listPatientPayments> | null;
}

export function periodReport(ctx: AppContext, period: Period, patientId?: string): ReportView {
  const toCollect = toCollectList(ctx, { startAt: period.startAt, endAt: period.endAt });
  const groups = patientId
    ? toCollect.patients.filter((p) => p.patientId === patientId)
    : toCollect.patients;
  const report = buildReport({
    period,
    today: instantToLocalDate(ctx.now()),
    payments: payments(ctx, period, patientId),
    visits: doneVisitsBetween(ctx.db, period.startAt, period.endAt, patientId).map((v) => ({
      ...v,
      date: instantToLocalDate(v.startAt),
    })),
    toCollect: {
      totalCents: groups.reduce((n, g) => n + g.totalCents, 0),
      byPatient: new Map(groups.map((g) => [g.patientId, g.totalCents])),
    },
    names: new Map(groups.map((g) => [g.patientId, g])),
  });
  return {
    ...report,
    previous: totals(ctx, shiftPeriod(period, -1), patientId),
    lastYear: period.kind === 'week' ? null : totals(ctx, samePeriodLastYear(period), patientId),
    patientPayments: patientId
      ? listPatientPayments(ctx.db, patientId).filter(
          (p) => p.paidOn >= period.startOn && p.paidOn < period.endOn,
        )
      : null,
  };
}

export type ExportFormat = 'xlsx' | 'csv' | 'pdf';

export const EXPORT_MIME: Record<ExportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  pdf: 'application/pdf',
};

/** Riepilogo mostrato prima di esportare (CA5). */
export function incomeExportPreview(
  ctx: AppContext,
  period: Period,
  patientId: string | null,
): IncomeExport {
  const patient = patientId ? (getPatient(ctx.db, patientId) ?? null) : null;
  const list = payments(ctx, period, patientId ?? undefined);
  const byPayment = new Map<string, ExportAllocation[]>();
  for (const { paymentId, ...a } of allocationsOfPayments(
    ctx.db,
    list.map((p) => p.id),
  )) {
    const mine = byPayment.get(paymentId);
    if (mine) mine.push(a);
    else byPayment.set(paymentId, [a]);
  }
  return buildIncomeExport(
    period,
    list.map((p) => ({ ...p, allocations: byPayment.get(p.id) ?? [] })),
    patient,
  );
}

/** Il file nel formato scelto (CA3, CA4). */
export function incomeExportFile(
  ctx: AppContext,
  period: Period,
  patientId: string | null,
  format: ExportFormat,
): { bytes: Uint8Array; fileName: string; mimeType: string; data: IncomeExport } {
  const data = incomeExportPreview(ctx, period, patientId);
  const fileName = `${data.fileBase}.${format}`;
  const profile = getProfile(ctx);
  const owner = profile.studioName || profile.fullName || 'Kinesis';
  const createdOn = instantToLocalDate(ctx.now());
  let bytes: Uint8Array;
  if (format === 'csv') bytes = new TextEncoder().encode(incomeCsv(data));
  else if (format === 'xlsx') bytes = incomeWorkbook(data, { owner, createdOn });
  else
    bytes = buildPdf(
      {
        heading: owner,
        lines: [
          `${data.title} · ${data.patientLabel}`,
          `${data.payments} ${data.payments === 1 ? 'pagamento' : 'pagamenti'} · creato il ${formatItalianDate(createdOn)}`,
        ],
        columns: ['Voce', 'Importo'],
        rows: incomePdfRows(data),
      },
      (page, pages) => `Pagina ${page} di ${pages}`,
    );
  return { bytes, fileName, mimeType: EXPORT_MIME[format], data };
}
