/**
 * File dei backup sul dispositivo (RF-BAK-05 "Scarica backup", RF-BAK-04 importazione da file).
 * Il file cifrato passa per la cache e viene cancellato dopo la condivisione (docs/09 §11).
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const MIME = 'application/octet-stream';
/** Copie di sicurezza locali conservate (prima di un ripristino, di un reset, di una migrazione). */
const LOCAL_COPIES = 3;

/** Apre il foglio di condivisione di Android: Drive, email, USB, "Salva in Download"… */
export async function shareBackupFile(bytes: Uint8Array, fileName: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  try {
    await Sharing.shareAsync(file.uri, { mimeType: MIME, dialogTitle: fileName });
    return true;
  } finally {
    if (file.exists) file.delete();
  }
}

export interface PickedBackup {
  name: string;
  bytes: Uint8Array;
}

export async function pickBackupFile(): Promise<PickedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const file = new File(asset.uri);
  try {
    return { name: asset.name, bytes: await file.bytes() };
  } finally {
    if (file.exists) file.delete();
  }
}

/** Copia di sicurezza nella memoria privata dell'app; tiene solo le ultime `LOCAL_COPIES`. */
export async function saveLocalSafetyCopy(bytes: Uint8Array, fileName: string): Promise<boolean> {
  const dir = new Directory(Paths.document, 'backups');
  if (!dir.exists) dir.create();
  const file = new File(dir, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  const copies = dir
    .list()
    .filter((e): e is File => e instanceof File && e.name.endsWith('.kbak'))
    .sort((a, b) => b.name.localeCompare(a.name));
  for (const old of copies.slice(LOCAL_COPIES)) old.delete();
  return true;
}
