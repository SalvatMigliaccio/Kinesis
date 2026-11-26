/**
 * Primitive crittografiche (ADR-05, ADR-06).
 * Implementazione iniziale in JS puro con @noble (verificata e usabile anche nei test);
 * lo spike C misura i tempi sul tablet e decide se passare a react-native-quick-crypto.
 */
import { gcm } from '@noble/ciphers/aes.js';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export type KdfParams =
  | { algorithm: 'scrypt'; N: number; r: number; p: number }
  | { algorithm: 'argon2id'; t: number; m: number; p: number };

/** Parametri di partenza; da calibrare nello spike C (obiettivo ≈ 1 s sul tablet). */
export const DEFAULT_KDF: KdfParams = { algorithm: 'scrypt', N: 2 ** 15, r: 8, p: 1 };

export const KEY_BYTES = 32;
export const NONCE_BYTES = 12;
export const SALT_BYTES = 16;

export type RandomBytes = (length: number) => Uint8Array;

export async function deriveKey(
  secret: string,
  salt: Uint8Array,
  params: KdfParams,
): Promise<Uint8Array> {
  const password = utf8ToBytes(secret.normalize('NFC'));
  if (params.algorithm === 'scrypt') {
    return scryptAsync(password, salt, {
      N: params.N,
      r: params.r,
      p: params.p,
      dkLen: KEY_BYTES,
      maxmem: 2 ** 30,
    });
  }
  return argon2idAsync(password, salt, { t: params.t, m: params.m, p: params.p, dkLen: KEY_BYTES });
}

/** Confronto in tempo costante. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export function encrypt(
  key: Uint8Array,
  plaintext: Uint8Array,
  random: RandomBytes,
  associatedData?: Uint8Array,
): { nonce: Uint8Array; ciphertext: Uint8Array } {
  const nonce = random(NONCE_BYTES);
  const ciphertext = gcm(key, nonce, associatedData).encrypt(plaintext);
  return { nonce, ciphertext };
}

/** Lancia un errore se la chiave è errata o i dati sono stati alterati (tag GCM). */
export function decrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  ciphertext: Uint8Array,
  associatedData?: Uint8Array,
): Uint8Array {
  return gcm(key, nonce, associatedData).decrypt(ciphertext);
}

export { bytesToHex, hexToBytes, utf8ToBytes };
