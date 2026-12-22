/** Cartella clinica per l'interfaccia: collega i casi d'uso al vault del dispositivo. */
import type { DocumentInput } from '../domain/documents';
import { clearTempFiles, shareFile } from '../infra/documents/media';
import { nativeVaultCipher } from '../infra/documents/vaultCipher';
import { deviceVaultStorage } from '../infra/documents/vaultStorage';
import { secureRandomBytes } from '../infra/platform/random';
import {
  addDocument,
  decryptForSharing,
  documentMaintenance,
  purgeDocument,
  readDocumentFile,
  removeDocumentFile,
  type DocumentDeps,
  type DocumentSaveResult,
  type NewFile,
} from './documents';
import { appContext, notifyChanged } from './runtime';
import { session } from './session';

const deps: DocumentDeps = {
  storage: deviceVaultStorage,
  cipher: nativeVaultCipher,
  random: secureRandomBytes,
};

export async function saveNewDocument(
  patientId: string,
  input: DocumentInput & { source: 'file' | 'camera' },
  files: readonly NewFile[],
): Promise<DocumentSaveResult> {
  const r = await addDocument(appContext(), deps, patientId, input, files);
  if (r.ok) notifyChanged('document', 'patient');
  return r;
}

export function readFile(fileId: string, part: 'content' | 'thumb') {
  return readDocumentFile(appContext(), deps, fileId, part);
}

export async function removeFile(fileId: string) {
  const r = await removeDocumentFile(appContext(), deps, fileId);
  if (r.ok) notifyChanged('document');
  return r;
}

export async function purge(documentId: string): Promise<void> {
  await purgeDocument(appContext(), deps, documentId);
  notifyChanged('document');
}

const EXTENSION = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' } as const;

/** Condivisione di un file, dopo l'avviso mostrato dall'interfaccia (RF-DOC-07). */
export async function shareDocumentFile(fileId: string): Promise<boolean> {
  const f = await decryptForSharing(appContext(), deps, fileId);
  const base = f.title.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'documento';
  const name = `${base}${f.position > 0 ? ` ${f.position + 1}` : ''}.${EXTENSION[f.mimeType]}`;
  return session.duringExternalActivity(() => shareFile(f.bytes, name, f.mimeType));
}

/** All'avvio e a ogni sblocco: file temporanei, cestino scaduto e orfani. Non blocca l'app. */
export async function maintainDocuments(): Promise<void> {
  clearTempFiles();
  try {
    const r = await documentMaintenance(appContext(), deps);
    if (r.purged) notifyChanged('document');
  } catch {
    // Riprova al prossimo sblocco (per esempio se l'app si è bloccata nel frattempo).
  }
}

export { clearTempFiles as clearDocumentTempFiles };
