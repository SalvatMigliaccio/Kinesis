/** Anteprima web di sviluppo: i file cifrati stanno in IndexedDB. Solo dati di prova. */
import type { VaultStorage } from './vault';

const STORE = 'files';
let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kinesis-vault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = action(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const deviceVaultStorage: VaultStorage = {
  async write(name, bytes) {
    await run('readwrite', (s) => s.put(bytes, name));
  },
  async read(name) {
    const bytes = await run<Uint8Array | undefined>('readonly', (s) => s.get(name));
    if (!bytes) throw new Error('File non trovato');
    return bytes;
  },
  async size(name) {
    const bytes = await run<Uint8Array | undefined>('readonly', (s) => s.get(name));
    return bytes?.length ?? null;
  },
  async remove(name) {
    await run('readwrite', (s) => s.delete(name));
  },
  async list() {
    return (await run('readonly', (s) => s.getAllKeys())).map(String);
  },
};
