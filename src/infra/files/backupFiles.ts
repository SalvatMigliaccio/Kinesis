/**
 * File dei backup sul dispositivo (RF-BAK-05 "Scarica backup", RF-BAK-04 importazione da file).
 * Il file cifrato passa per la cache e viene cancellato dopo la condivisione (docs/09 §11). Con i
 * documenti può superare 1 GB: si scrive e si legge a pezzi, mai tutto in memoria.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { ByteSource } from '../backup/kbak';

const MIME = 'application/octet-stream';
/** Copie di sicurezza locali conservate (prima di un ripristino, di un reset, di una migrazione). */
const LOCAL_COPIES = 3;

/** Scrive il contenuto passando un pezzo alla volta. */
export type WriteContent = (sink: (bytes: Uint8Array) => Promise<void>) => Promise<void>;

async function writeFile(file: File, write: WriteContent): Promise<void> {
  if (file.exists) file.delete();
  file.create();
  const handle = file.open(FileMode.ReadWrite);
  try {
    await write((bytes) => handle.writeBytes(bytes));
  } catch (e) {
    handle.close();
    file.delete();
    throw e;
  }
  handle.close();
}

/** Apre il foglio di condivisione di Android: Drive, email, USB, "Salva in Download"… */
export async function shareBackupFile(write: WriteContent, fileName: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, fileName);
  await writeFile(file, write);
  try {
    await Sharing.shareAsync(file.uri, { mimeType: MIME, dialogTitle: fileName });
    return true;
  } finally {
    if (file.exists) file.delete();
  }
}

export interface PickedBackup {
  name: string;
  source: ByteSource;
  /** Chiude il file e cancella la copia in cache. */
  release: () => void;
}

export async function pickBackupFile(): Promise<PickedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const file = new File(asset.uri);
  const handle = file.open(FileMode.ReadOnly);
  return {
    name: asset.name,
    source: {
      size: handle.size ?? 0,
      async read(offset, length) {
        handle.offset = offset;
        return handle.readBytes(length);
      },
    },
    release: () => {
      handle.close();
      if (file.exists) file.delete();
    },
  };
}

/** Copia di sicurezza nella memoria privata dell'app; tiene solo le ultime `LOCAL_COPIES`. */
export async function saveLocalSafetyCopy(
  write: WriteContent,
  fileName: string,
  sizeBytes: number,
): Promise<boolean> {
  if (Paths.availableDiskSpace < sizeBytes * 1.1) throw new Error('disk_full');
  const dir = new Directory(Paths.document, 'backups');
  if (!dir.exists) dir.create();
  await writeFile(new File(dir, fileName), write);
  const copies = dir
    .list()
    .filter((e): e is File => e instanceof File && e.name.endsWith('.kbak'))
    .sort((a, b) => b.name.localeCompare(a.name));
  for (const old of copies.slice(LOCAL_COPIES)) old.delete();
  return true;
}
