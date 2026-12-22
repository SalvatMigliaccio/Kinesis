/** Esportazione degli incassi per l'interfaccia: crea il file e apre la condivisione (RF-REP-06). */
import type { Period } from '../domain/time';
import { shareFile } from '../infra/documents/media';
import { incomeExportFile, type ExportFormat } from './reports';
import { appContext } from './runtime';
import { session } from './session';

export async function shareIncomeExport(
  period: Period,
  patientId: string | null,
  format: ExportFormat,
): Promise<boolean> {
  const file = incomeExportFile(appContext(), period, patientId, format);
  return session.duringExternalActivity(() => shareFile(file.bytes, file.fileName, file.mimeType));
}
