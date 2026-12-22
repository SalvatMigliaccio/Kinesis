/** Variante per l'anteprima web di sviluppo: file del browser, nessuna cache da ripulire. */
import * as DocumentPicker from 'expo-document-picker';

export interface PickedFile {
  name: string;
  uri: string;
  size: number;
}

export async function pickFiles(): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    multiple: true,
    base64: false,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({
    name: a.name,
    uri: a.file ? URL.createObjectURL(a.file) : a.uri,
    size: a.size ?? a.file?.size ?? 0,
  }));
}

export async function readUri(uri: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(uri)).arrayBuffer());
}

export function discardUri(uri: string): void {
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
}

export async function shareFile(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
): Promise<boolean> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function clearTempFiles(): void {}
