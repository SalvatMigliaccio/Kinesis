/**
 * Variante per l'anteprima web di sviluppo: il backup si scarica come file del browser e si
 * importa con il selettore di file. Nessuna copia locale (il browser non ha una memoria privata).
 */
import * as DocumentPicker from 'expo-document-picker';

export async function shareBackupFile(bytes: Uint8Array, fileName: string): Promise<boolean> {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: 'application/octet-stream' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export interface PickedBackup {
  name: string;
  bytes: Uint8Array;
}

export async function pickBackupFile(): Promise<PickedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*' });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  return { name: asset.name, bytes: new Uint8Array(await blob.arrayBuffer()) };
}

export async function saveLocalSafetyCopy(): Promise<boolean> {
  return false;
}
