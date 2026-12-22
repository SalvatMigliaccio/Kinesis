/**
 * Casi d'uso della cartella clinica (RF-DOC-01…07, ADR-16, docs/04 §5.7). I file si cifrano prima
 * di toccare il disco; le righe si scrivono dopo i file, così un'interruzione lascia al massimo un
 * file orfano, che la pulizia all'avvio cancella.
 */
import {
  deleteDocumentFileRow,
  deleteDocumentRow,
  documentFiles,
  documentsTrashedBefore,
  getDocument,
  getDocumentFile,
  insertDocument,
  insertDocumentEvent,
  insertDocumentFiles,
  refreshDocumentTotals,
  updateDocumentRow,
  vaultReferences,
} from '../data/repositories/documents';
import { getPatient, updatePatientRow } from '../data/repositories/patients';
import { getPlan } from '../data/repositories/plans';
import type { DbOrTx } from '../data/types';
import {
  MAX_FILE_BYTES,
  trashLimit,
  validateDocument,
  type DocumentError,
  type DocumentInput,
  type DocumentMime,
} from '../domain/documents';
import type { Vault } from '../infra/documents/vault';
import { bytesToHex, KEY_BYTES, type RandomBytes } from '../infra/security/crypto';
import type { AppContext } from './context';

export interface DocumentDeps extends Vault {
  random: RandomBytes;
}

export interface NewFile {
  mimeType: DocumentMime;
  bytes: Uint8Array;
  thumb: Uint8Array | null;
}

export type DocumentSaveError =
  DocumentError | 'patient_not_found' | 'plan_invalid' | 'files_required' | 'file_too_large';
export type DocumentSaveResult =
  { ok: true; id: string } | { ok: false; errors: DocumentSaveError[] };

type EventAction = Parameters<typeof insertDocumentEvent>[1]['action'];

function logEvent(
  ctx: AppContext,
  db: DbOrTx,
  patientId: string,
  documentId: string | null,
  action: EventAction,
): void {
  insertDocumentEvent(db, {
    id: ctx.newId(),
    patientId,
    documentId,
    action,
    at: ctx.now().toISOString(),
  });
}

function planProblem(ctx: AppContext, patientId: string, planId?: string | null): boolean {
  return !!planId && getPlan(ctx.db, planId)?.patientId !== patientId;
}

/** Scritture in corso: i loro file non hanno ancora una riga e non vanno presi per orfani. */
let writing = 0;

export async function addDocument(
  ctx: AppContext,
  deps: DocumentDeps,
  patientId: string,
  input: DocumentInput & { source: 'file' | 'camera' },
  files: readonly NewFile[],
): Promise<DocumentSaveResult> {
  const errors: DocumentSaveError[] = [...validateDocument(input)];
  if (!getPatient(ctx.db, patientId)) errors.push('patient_not_found');
  if (planProblem(ctx, patientId, input.planId)) errors.push('plan_invalid');
  if (files.length === 0) errors.push('files_required');
  if (files.some((f) => f.bytes.length > MAX_FILE_BYTES)) errors.push('file_too_large');
  if (errors.length) return { ok: false, errors };

  const id = ctx.newId();
  const now = ctx.now().toISOString();
  const written: string[] = [];
  const store = async (data: Uint8Array) => {
    const name = `${bytesToHex(deps.random(16))}.bin`;
    written.push(name);
    await deps.storage.write(name, data);
    return name;
  };
  writing++;
  try {
    const rows: Parameters<typeof insertDocumentFiles>[1] = [];
    for (const [position, file] of files.entries()) {
      const contentKey = bytesToHex(deps.random(KEY_BYTES));
      const content = await deps.cipher.seal(file.bytes, contentKey);
      // Stessa chiave, nonce diverso: lo genera `seal` a ogni chiamata.
      const thumb = file.thumb ? await deps.cipher.seal(file.thumb, contentKey) : null;
      rows.push({
        id: ctx.newId(),
        documentId: id,
        position,
        mimeType: file.mimeType,
        sizeBytes: file.bytes.length,
        vaultFile: await store(content.data),
        contentKey,
        contentNonce: content.nonce,
        contentSha256: await deps.cipher.sha256(content.data),
        thumbFile: thumb ? await store(thumb.data) : null,
        thumbNonce: thumb?.nonce ?? null,
        createdAt: now,
        updatedAt: now,
      });
    }
    ctx.db.transaction((tx) => {
      insertDocument(tx, {
        id,
        patientId,
        planId: input.planId ?? null,
        kind: input.kind!,
        title: input.title.trim(),
        documentOn: input.documentOn,
        filesCount: files.length,
        totalSizeBytes: files.reduce((n, f) => n + f.bytes.length, 0),
        source: input.source,
        notes: input.notes?.trim() || null,
        createdAt: now,
        updatedAt: now,
      });
      insertDocumentFiles(tx, rows);
      logEvent(ctx, tx, patientId, id, 'added');
      updatePatientRow(tx, patientId, { lastUsedAt: now });
    });
  } catch (e) {
    for (const name of written) await deps.storage.remove(name).catch(() => {});
    throw e;
  } finally {
    writing--;
  }
  return { ok: true, id };
}

export function updateDocument(
  ctx: AppContext,
  id: string,
  input: DocumentInput,
): DocumentSaveResult | { ok: false; errors: 'not_found'[] } {
  const row = getDocument(ctx.db, id);
  if (!row) return { ok: false, errors: ['not_found'] };
  const errors: DocumentSaveError[] = [...validateDocument(input)];
  if (planProblem(ctx, row.patientId, input.planId)) errors.push('plan_invalid');
  if (errors.length) return { ok: false, errors };
  updateDocumentRow(ctx.db, id, {
    kind: input.kind!,
    title: input.title.trim(),
    documentOn: input.documentOn,
    planId: input.planId ?? null,
    notes: input.notes?.trim() || null,
    updatedAt: ctx.now().toISOString(),
  });
  return { ok: true, id };
}

/** Sposta nel cestino, da cui si recupera per 30 giorni (RF-DOC-06 CA2). */
export function trashDocument(ctx: AppContext, id: string): boolean {
  return setTrashed(ctx, id, true);
}

export function restoreDocument(ctx: AppContext, id: string): boolean {
  return setTrashed(ctx, id, false);
}

function setTrashed(ctx: AppContext, id: string, trashed: boolean): boolean {
  const row = getDocument(ctx.db, id);
  if (!row || !!row.deletedAt === trashed) return false;
  const now = ctx.now().toISOString();
  ctx.db.transaction((tx) => {
    updateDocumentRow(tx, id, { deletedAt: trashed ? now : null, updatedAt: now });
    logEvent(ctx, tx, row.patientId, id, trashed ? 'deleted' : 'restored');
  });
  return true;
}

/** Cancellazione definitiva: prima le righe (con le chiavi), poi i file. */
export async function purgeDocument(
  ctx: AppContext,
  deps: DocumentDeps,
  id: string,
): Promise<boolean> {
  const row = getDocument(ctx.db, id);
  if (!row) return false;
  const files = documentFiles(ctx.db, id);
  ctx.db.transaction((tx) => {
    deleteDocumentRow(tx, id);
    logEvent(ctx, tx, row.patientId, null, 'purged');
  });
  await removeFiles(deps, files);
  return true;
}

async function removeFiles(
  deps: DocumentDeps,
  files: readonly { vaultFile: string; thumbFile: string | null }[],
): Promise<void> {
  for (const f of files) {
    await deps.storage.remove(f.vaultFile);
    if (f.thumbFile) await deps.storage.remove(f.thumbFile);
  }
}

/** Toglie una pagina o foto da un documento; l'ultima non si toglie (docs/04 §5.6). */
export async function removeDocumentFile(
  ctx: AppContext,
  deps: DocumentDeps,
  fileId: string,
): Promise<{ ok: true } | { ok: false; reason: 'not_found' | 'last_file' }> {
  const file = getDocumentFile(ctx.db, fileId);
  if (!file) return { ok: false, reason: 'not_found' };
  if (documentFiles(ctx.db, file.documentId).length <= 1) return { ok: false, reason: 'last_file' };
  ctx.db.transaction((tx) => {
    deleteDocumentFileRow(tx, fileId);
    refreshDocumentTotals(tx, file.documentId, ctx.now().toISOString());
  });
  await removeFiles(deps, [file]);
  return { ok: true };
}

/** Il file manca o non supera il controllo di integrità: si recupera da un backup. */
export class DocumentDamagedError extends Error {}

/** Contenuto (o miniatura) in base64, decifrato solo in memoria (RF-DOC-04 CA4, RF-DOC-05 CA3). */
export async function readDocumentFile(
  ctx: AppContext,
  deps: DocumentDeps,
  fileId: string,
  part: 'content' | 'thumb',
): Promise<{ base64: string; mimeType: DocumentMime }> {
  const f = getDocumentFile(ctx.db, fileId);
  const name = part === 'thumb' ? f?.thumbFile : f?.vaultFile;
  const nonce = part === 'thumb' ? f?.thumbNonce : f?.contentNonce;
  if (!f || !name || !nonce) throw new DocumentDamagedError('missing');
  try {
    const data = await deps.storage.read(name);
    return {
      base64: await deps.cipher.openBase64(data, f.contentKey, nonce),
      mimeType: part === 'thumb' ? 'image/jpeg' : f.mimeType,
    };
  } catch {
    throw new DocumentDamagedError('unreadable');
  }
}

/** File in chiaro per la condivisione esplicita (RF-DOC-07); l'evento resta nel registro. */
export async function decryptForSharing(
  ctx: AppContext,
  deps: DocumentDeps,
  fileId: string,
): Promise<{ bytes: Uint8Array; mimeType: DocumentMime; title: string; position: number }> {
  const f = getDocumentFile(ctx.db, fileId);
  const doc = f && getDocument(ctx.db, f.documentId);
  if (!f || !doc) throw new DocumentDamagedError('missing');
  let bytes: Uint8Array;
  try {
    bytes = await deps.cipher.open(
      await deps.storage.read(f.vaultFile),
      f.contentKey,
      f.contentNonce,
    );
  } catch {
    throw new DocumentDamagedError('unreadable');
  }
  logEvent(ctx, ctx.db, doc.patientId, doc.id, 'shared');
  return { bytes, mimeType: f.mimeType, title: doc.title, position: f.position };
}

export function logDocumentOpened(ctx: AppContext, id: string): void {
  const doc = getDocument(ctx.db, id);
  if (doc) logEvent(ctx, ctx.db, doc.patientId, id, 'opened');
}

/** File del vault che nessuna riga cita (interruzioni, vecchi dati dopo un ripristino). */
export async function removeOrphanFiles(ctx: AppContext, deps: Vault): Promise<number> {
  if (writing > 0) return 0;
  const names = await deps.storage.list();
  if (writing > 0) return 0;
  const used = new Set(vaultReferences(ctx.db).map((r) => r.file));
  const orphans = names.filter((n) => !used.has(n));
  for (const name of orphans) await deps.storage.remove(name);
  return orphans.length;
}

/** Pulizia all'avvio: cestino oltre i 30 giorni e file orfani (docs/04 §5.7). */
export async function documentMaintenance(
  ctx: AppContext,
  deps: DocumentDeps,
): Promise<{ purged: number; orphans: number }> {
  const expired = documentsTrashedBefore(ctx.db, trashLimit(ctx.now()));
  for (const id of expired) await purgeDocument(ctx, deps, id);
  return { purged: expired.length, orphans: await removeOrphanFiles(ctx, deps) };
}
