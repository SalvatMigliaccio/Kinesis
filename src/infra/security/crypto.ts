/**
 * Primitive crittografiche (ADR-05, ADR-06).
 * La chiave dal codice di accesso si deriva con PBKDF2-HMAC-SHA256 del sistema (modulo nativo
 * locale): scrypt in JavaScript richiedeva troppo tempo sul dispositivo. scrypt e Argon2id restano
 * per aprire i dati creati prima (verificatori e backup portano con sé i propri parametri).
 */
import { gcm } from '@noble/ciphers/aes.js';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import { pbkdf2Available, pbkdf2Sha256 } from './pbkdf2';

export type KdfParams =
  | { algorithm: 'pbkdf2-sha256'; iterations: number }
  | { algorithm: 'scrypt'; N: number; r: number; p: number }
  | { algorithm: 'argon2id'; t: number; m: number; p: number };

/** Parametri di scrypt usati fino al 22/12/2026: servono ad aprire codici e backup di allora. */
export const LEGACY_KDF: KdfParams = { algorithm: 'scrypt', N: 2 ** 15, r: 8, p: 1 };

/** 600.000 iterazioni: la raccomandazione OWASP per PBKDF2-HMAC-SHA256. */
export const PBKDF2_KDF: KdfParams = { algorithm: 'pbkdf2-sha256', iterations: 600_000 };

/**
 * Parametri per le nuove chiavi: PBKDF2 dove c'è un'implementazione veloce (nativa o WebCrypto);
 * altrimenti scrypt, perché PBKDF2 in JavaScript sarebbe ancora più lento.
 */
export function preferredKdf(): KdfParams {
  return pbkdf2Available() ? PBKDF2_KDF : LEGACY_KDF;
}

/** Compatibilità: i nuovi dati usano `preferredKdf()`. */
export const DEFAULT_KDF: KdfParams = LEGACY_KDF;

export const KEY_BYTES = 32;
export const NONCE_BYTES = 12;
export const SALT_BYTES = 16;

export type RandomBytes = (length: number) => Uint8Array;

export async function deriveKey(
  secret: string,
  salt: Uint8Array,
  params: KdfParams,
): Promise<Uint8Array> {
  if (params.algorithm === 'pbkdf2-sha256')
    // Esadecimale dei byte UTF-8: solo caratteri ASCII, identici in ogni implementazione.
    return pbkdf2Sha256(
      bytesToHex(utf8ToBytes(secret.normalize('NFC'))),
      salt,
      params.iterations,
      KEY_BYTES,
    );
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
