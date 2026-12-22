/** Repository della cartella clinica: documenti, file cifrati e registro degli accessi (RF-DOC). */
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lt, sum } from 'drizzle-orm';

import { document, documentEvent, documentFile } from '../schema';
import type { DbOrTx } from '../types';

export type DocumentRow = typeof document.$inferSelect;
export type DocumentFileRow = typeof documentFile.$inferSelect;

/** File senza chiavi: è quello che vede l'interfaccia. */
export type DocumentFileView = Pick<
  DocumentFileRow,
  'id' | 'documentId' | 'position' | 'mimeType' | 'sizeBytes'
> & { hasThumb: boolean };

export interface DocumentView extends DocumentRow {
  files: DocumentFileView[];
}

export function insertDocument(db: DbOrTx, row: typeof document.$inferInsert): void {
  db.insert(document).values(row).run();
}

export function insertDocumentFiles(db: DbOrTx, rows: (typeof documentFile.$inferInsert)[]): void {
  if (rows.length) db.insert(documentFile).values(rows).run();
}

export function getDocument(db: DbOrTx, id: string): DocumentRow | undefined {
  return db.select().from(document).where(eq(document.id, id)).get();
}

export function updateDocumentRow(
  db: DbOrTx,
  id: string,
  values: Partial<typeof document.$inferInsert>,
): void {
  db.update(document).set(values).where(eq(document.id, id)).run();
}

export function deleteDocumentRow(db: DbOrTx, id: string): void {
  db.delete(document).where(eq(document.id, id)).run();
}

export function documentFiles(db: DbOrTx, documentId: string): DocumentFileRow[] {
  return db
    .select()
    .from(documentFile)
    .where(eq(documentFile.documentId, documentId))
    .orderBy(asc(documentFile.position))
    .all();
}

export function getDocumentFile(db: DbOrTx, id: string): DocumentFileRow | undefined {
  return db.select().from(documentFile).where(eq(documentFile.id, id)).get();
}

export function deleteDocumentFileRow(db: DbOrTx, id: string): void {
  db.delete(documentFile).where(eq(documentFile.id, id)).run();
}

/** Numero di file e dimensione totale del documento, ricalcolati dalle righe. */
export function refreshDocumentTotals(db: DbOrTx, id: string, updatedAt: string): void {
  const t = db
    .select({ n: count(), size: sum(documentFile.sizeBytes) })
    .from(documentFile)
    .where(eq(documentFile.documentId, id))
    .get();
  updateDocumentRow(db, id, {
    filesCount: t?.n ?? 0,
    totalSizeBytes: Number(t?.size ?? 0),
    updatedAt,
  });
}

/** Documenti del paziente dal più recente per data del documento; `trashed` per il cestino. */
export function listDocuments(db: DbOrTx, patientId: string, trashed = false): DocumentView[] {
  const docs = db
    .select()
    .from(document)
    .where(
      and(
        eq(document.patientId, patientId),
        trashed ? isNotNull(document.deletedAt) : isNull(document.deletedAt),
      ),
    )
    .orderBy(desc(document.documentOn), desc(document.createdAt))
    .all();
  if (docs.length === 0) return [];
  const files = db
    .select({
      id: documentFile.id,
      documentId: documentFile.documentId,
      position: documentFile.position,
      mimeType: documentFile.mimeType,
      sizeBytes: documentFile.sizeBytes,
      thumbFile: documentFile.thumbFile,
    })
    .from(documentFile)
    .innerJoin(document, eq(document.id, documentFile.documentId))
    .where(eq(document.patientId, patientId))
    .orderBy(asc(documentFile.position))
    .all();
  const byDoc = new Map<string, DocumentFileView[]>();
  for (const { thumbFile, ...f } of files)
    byDoc.set(f.documentId, [...(byDoc.get(f.documentId) ?? []), { ...f, hasThumb: !!thumbFile }]);
  return docs.map((d) => ({ ...d, files: byDoc.get(d.id) ?? [] }));
}

export function countDocuments(db: DbOrTx, patientId: string): number {
  return (
    db
      .select({ n: count() })
      .from(document)
      .where(and(eq(document.patientId, patientId), isNull(document.deletedAt)))
      .get()?.n ?? 0
  );
}

export function documentsTrashedBefore(db: DbOrTx, limit: string): string[] {
  return db
    .select({ id: document.id })
    .from(document)
    .where(lt(document.deletedAt, limit))
    .all()
    .map((r) => r.id);
}

/** Tutti i file del vault citati dal database: contenuti (con hash) e miniature. */
export function vaultReferences(db: DbOrTx): { file: string; sha256: string | null }[] {
  return db
    .select({
      file: documentFile.vaultFile,
      sha256: documentFile.contentSha256,
      thumb: documentFile.thumbFile,
    })
    .from(documentFile)
    .orderBy(asc(documentFile.id))
    .all()
    .flatMap((r) => [
      { file: r.file, sha256: r.sha256 as string | null },
      ...(r.thumb ? [{ file: r.thumb, sha256: null }] : []),
    ]);
}

export function insertDocumentEvent(db: DbOrTx, row: typeof documentEvent.$inferInsert): void {
  db.insert(documentEvent).values(row).run();
}

export function documentEvents(db: DbOrTx, patientId: string) {
  return db
    .select()
    .from(documentEvent)
    .where(eq(documentEvent.patientId, patientId))
    .orderBy(desc(documentEvent.at), desc(documentEvent.id))
    .all();
}

export function filesOfDocuments(db: DbOrTx, ids: string[]): DocumentFileRow[] {
  return ids.length
    ? db.select().from(documentFile).where(inArray(documentFile.documentId, ids)).all()
    : [];
}
