/** Vault in memoria per i test: stessa cifratura (AES-256-GCM), con @noble al posto del nativo. */
import { randomBytes } from 'node:crypto';

import { sha256 } from '@noble/hashes/sha2.js';

import type { Vault } from '../../src/infra/documents/vault';
import { bytesToHex, decrypt, encrypt, hexToBytes } from '../../src/infra/security/crypto';

export interface MemoryVault extends Vault {
  files: Map<string, Uint8Array>;
}

export function memoryVault(): MemoryVault {
  const files = new Map<string, Uint8Array>();
  const read = async (name: string) => {
    const bytes = files.get(name);
    if (!bytes) throw new Error('File non trovato');
    return bytes;
  };
  const open = async (data: Uint8Array, key: string, nonce: string) =>
    decrypt(hexToBytes(key), hexToBytes(nonce), data);
  return {
    files,
    storage: {
      write: async (name, bytes) => void files.set(name, bytes.slice()),
      read,
      size: async (name) => files.get(name)?.length ?? null,
      remove: async (name) => void files.delete(name),
      list: async () => [...files.keys()],
    },
    cipher: {
      async seal(plain, key) {
        const r = encrypt(hexToBytes(key), plain, (n) => new Uint8Array(randomBytes(n)));
        return { nonce: bytesToHex(r.nonce), data: r.ciphertext };
      },
      open,
      openBase64: async (...args) => Buffer.from(await open(...args)).toString('base64'),
      sha256: async (data) => bytesToHex(sha256(data)),
    },
  };
}
