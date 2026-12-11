/**
 * Keyring per l'**anteprima web di sviluppo**: expo-secure-store non esiste sul web.
 * I valori finiscono nel localStorage del browser, quindi NON sono protetti: va bene solo per
 * provare le schermate in locale. In una build web di produzione il modulo si rifiuta di partire.
 */
import type { Keyring, KeyringKey } from './keyring';

export type { Keyring, KeyringKey } from './keyring';

const PREFIX = 'kinesis-dev-preview.';

function assertDevPreview(): void {
  if (!__DEV__) throw new Error('Kinesis non supporta il web in produzione.');
}

export const secureStoreKeyring: Keyring = {
  async get(key) {
    assertDevPreview();
    return globalThis.localStorage?.getItem(PREFIX + key) ?? null;
  },
  async set(key, value) {
    assertDevPreview();
    globalThis.localStorage?.setItem(PREFIX + key, value);
  },
  async remove(key) {
    assertDevPreview();
    globalThis.localStorage?.removeItem(PREFIX + key);
  },
};

export function memoryKeyring(initial: Partial<Record<KeyringKey, string>> = {}): Keyring {
  const store = new Map<KeyringKey, string>(Object.entries(initial) as [KeyringKey, string][]);
  return {
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      store.set(key, value);
    },
    remove: async (key) => {
      store.delete(key);
    },
  };
}
