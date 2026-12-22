/**
 * File in arrivo e in uscita dalla cartella clinica. Selettore, fotocamera e ritaglio lasciano copie
 * in chiaro nella cache dell'app: si cancellano appena lette, e comunque al blocco e all'avvio
 * (RNF-SEC-14).
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface PickedFile {
  name: string;
  uri: string;
  size: number;
}

const SHARE_DIR = 'documenti-condivisi';
/** Cartelle della cache in cui i moduli Expo e la condivisione scrivono file in chiaro. */
const TEMP_DIRS = ['DocumentPicker', 'Camera', 'ImageManipulator', SHARE_DIR];

export async function pickFiles(): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({
    name: a.name,
    uri: a.uri,
    size: a.size ?? new File(a.uri).size,
  }));
}

export async function readUri(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

export function discardUri(uri: string): void {
  if (!uri.startsWith('file:')) return;
  const file = new File(uri);
  if (file.exists) file.delete();
}

export async function shareFile(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const dir = new Directory(Paths.cache, SHARE_DIR);
  if (!dir.exists) dir.create();
  const file = new File(dir, fileName);
  if (file.exists) file.delete();
  file.create();
  try {
    await file.write(bytes);
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
    return true;
  } finally {
    if (file.exists) file.delete();
  }
}

export function clearTempFiles(): void {
  for (const name of TEMP_DIRS) {
    const dir = new Directory(Paths.cache, name);
    try {
      if (dir.exists) dir.delete();
    } catch {
      // Un file ancora in uso si cancella al prossimo passaggio.
    }
  }
}
