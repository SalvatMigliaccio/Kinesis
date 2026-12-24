import type { ExternalFileStorage } from '../../src/application/externalStore';

/** File dei convenzionati in memoria: `bytes` è ciò che finirebbe su disco. */
export function memoryExternalFile(): ExternalFileStorage & { bytes: Uint8Array | null } {
  const file = {
    bytes: null as Uint8Array | null,
    read: () => file.bytes,
    write: (b: Uint8Array) => {
      file.bytes = b.slice();
    },
    remove: () => {
      file.bytes = null;
    },
  };
  return file;
}
