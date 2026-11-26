/**
 * Unico punto di accesso al secure storage (docs/09-architettura.md §8.1).
 */
import * as SecureStore from 'expo-secure-store';

export interface Keyring {
  get(key: KeyringKey): Promise<string | null>;
  set(key: KeyringKey, value: string): Promise<void>;
  remove(key: KeyringKey): Promise<void>;
}

export type KeyringKey = 'db_key' | 'code_verifier' | 'backup_key' | 'lockout';

const PREFIX = 'kinesis.';
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export const secureStoreKeyring: Keyring = {
  get: (key) => SecureStore.getItemAsync(PREFIX + key, OPTIONS),
  set: (key, value) => SecureStore.setItemAsync(PREFIX + key, value, OPTIONS),
  remove: (key) => SecureStore.deleteItemAsync(PREFIX + key, OPTIONS),
};

/** Keyring in memoria per i test. */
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
