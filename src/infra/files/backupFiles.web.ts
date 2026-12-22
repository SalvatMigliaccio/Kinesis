/**
 * Variante per l'anteprima web di sviluppo: il backup si scarica come file del browser e si
 * importa con il selettore di file. Nessuna copia locale (il browser non ha una memoria privata).
 */
import * as DocumentPicker from 'expo-document-picker';

import { bytesSource, type ByteSource } from '../backup/kbak';

export type WriteContent = (sink: (bytes: Uint8Array) => Promise<void>) => Promise<void>;

export async function shareBackupFile(write: WriteContent, fileName: string): Promise<boolean> {
  const parts: BlobPart[] = [];
  await write(async (bytes) => {
    parts.push(bytes as BlobPart);
  });
  const url = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' }));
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
  source: ByteSource;
  release: () => void;
}

export async function pickBackupFile(): Promise<PickedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*' });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  return {
    name: asset.name,
    source: bytesSource(new Uint8Array(await blob.arrayBuffer())),
    release: () => {},
  };
}

export async function receiveBackupFile(
  fileName: string,
  _sizeBytes: number,
  write: WriteContent,
): Promise<PickedBackup> {
  const parts: Uint8Array[] = [];
  await write(async (bytes) => {
    parts.push(bytes);
  });
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return { name: fileName, source: bytesSource(all), release: () => {} };
}

export async function saveLocalSafetyCopy(
  _write: WriteContent,
  _fileName: string,
  _sizeBytes: number,
): Promise<boolean> {
  return false;
}
