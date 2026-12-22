/**
 * PBKDF2-HMAC-SHA256: nativo sul dispositivo (modules/kinesis-kdf), @noble altrove (test, build
 * senza il modulo). La password è l'esadecimale dei byte UTF-8 del codice, uguale ovunque.
 */
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import { nativeKdf } from '../../../modules/kinesis-kdf';

export function pbkdf2Available(): boolean {
  return nativeKdf != null;
}

export async function pbkdf2Sha256(
  password: string,
  salt: Uint8Array,
  iterations: number,
  length: number,
): Promise<Uint8Array> {
  if (nativeKdf)
    return hexToBytes(await nativeKdf.pbkdf2Sha256(password, bytesToHex(salt), iterations, length));
  return pbkdf2Async(sha256, utf8ToBytes(password), salt, { c: iterations, dkLen: length });
}
