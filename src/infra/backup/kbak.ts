/**
 * Formato del file di backup `.kbak` (ADR-06, ADR-17, docs/09-architettura.md §9.1).
 *
 *   "KINESISBK" (9 byte) | lunghezza intestazione (4 byte, big endian) | intestazione JSON (UTF-8)
 *   | testo cifrato AES-256-GCM (con tag)
 *
 * L'intestazione è in chiaro, ma è inclusa nei dati autenticati (AAD): alterarla fa fallire la
 * decifratura. Il contenuto cifrato è il manifesto JSON compresso con gzip.
 */
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { sha256 } from '@noble/hashes/sha2.js';

import {
  bytesToHex,
  decrypt,
  deriveKey,
  encrypt,
  hexToBytes,
  type KdfParams,
  type RandomBytes,
} from '../security/crypto';

export const KBAK_MAGIC = 'KINESISBK';
/** v2: manifesto + blob (ADR-17), fissato già in M3 anche senza documenti. */
export const KBAK_FORMAT_VERSION = 2;

export interface KbakHeader {
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  kdf: KdfParams;
  salt: string; // hex
  keyGeneration: number;
  nonce: string; // hex
}

/** Contenuto cifrato del backup. */
export interface BackupManifest {
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  counts: Record<string, number>;
  tables: Record<string, Record<string, unknown>[]>;
  /** Blob dei documenti citati (hash SHA-256): vuoto finché non arriva la cartella clinica (M6). */
  blobs: string[];
  /** SHA-256 di `tables` serializzato, controllato al ripristino. */
  tablesSha256: string;
}

export type KbakErrorCode =
  | 'not_a_backup'
  | 'format_unsupported'
  | 'schema_newer'
  | 'wrong_code_or_corrupted'
  | 'checksum_mismatch';

export class KbakError extends Error {
  constructor(public readonly code: KbakErrorCode) {
    super(code);
  }
}

const enc = (s: string) => strToU8(s);

export function tablesChecksum(tables: BackupManifest['tables']): string {
  return bytesToHex(sha256(enc(JSON.stringify(tables))));
}

export function encodeKbak(
  manifest: Omit<BackupManifest, 'tablesSha256' | 'formatVersion'>,
  key: { key: Uint8Array; salt: Uint8Array; kdf: KdfParams; keyGeneration: number },
  random: RandomBytes,
): Uint8Array {
  const full: BackupManifest = {
    ...manifest,
    formatVersion: KBAK_FORMAT_VERSION,
    tablesSha256: tablesChecksum(manifest.tables),
  };
  const plaintext = gzipSync(enc(JSON.stringify(full)), { level: 6 });
  const nonce = random(12);
  const header: KbakHeader = {
    formatVersion: KBAK_FORMAT_VERSION,
    schemaVersion: manifest.schemaVersion,
    appVersion: manifest.appVersion,
    createdAt: manifest.createdAt,
    kdf: key.kdf,
    salt: bytesToHex(key.salt),
    keyGeneration: key.keyGeneration,
    nonce: bytesToHex(nonce),
  };
  const headerBytes = enc(JSON.stringify(header));
  const prefix = new Uint8Array(KBAK_MAGIC.length + 4 + headerBytes.length);
  prefix.set(enc(KBAK_MAGIC), 0);
  new DataView(prefix.buffer).setUint32(KBAK_MAGIC.length, headerBytes.length);
  prefix.set(headerBytes, KBAK_MAGIC.length + 4);
  // La nonce è già nell'intestazione: la si riusa passando un generatore che la restituisce.
  const { ciphertext } = encrypt(key.key, plaintext, () => nonce, prefix);
  const out = new Uint8Array(prefix.length + ciphertext.length);
  out.set(prefix, 0);
  out.set(ciphertext, prefix.length);
  return out;
}

function split(bytes: Uint8Array): { header: KbakHeader; prefix: Uint8Array; body: Uint8Array } {
  const magicLen = KBAK_MAGIC.length;
  if (bytes.length < magicLen + 4 || strFromU8(bytes.subarray(0, magicLen)) !== KBAK_MAGIC)
    throw new KbakError('not_a_backup');
  const headerLen = new DataView(bytes.buffer, bytes.byteOffset).getUint32(magicLen);
  const end = magicLen + 4 + headerLen;
  if (end > bytes.length) throw new KbakError('not_a_backup');
  let header: KbakHeader;
  try {
    header = JSON.parse(strFromU8(bytes.subarray(magicLen + 4, end))) as KbakHeader;
  } catch {
    throw new KbakError('not_a_backup');
  }
  return { header, prefix: bytes.subarray(0, end), body: bytes.subarray(end) };
}

/** Legge solo l'intestazione in chiaro (data, versione), senza codice. */
export function readKbakHeader(bytes: Uint8Array, currentSchemaVersion: number): KbakHeader {
  const { header } = split(bytes);
  if (header.formatVersion !== KBAK_FORMAT_VERSION) throw new KbakError('format_unsupported');
  if (header.schemaVersion > currentSchemaVersion) throw new KbakError('schema_newer');
  return header;
}

/** Decifra con il codice di accesso con cui il backup è stato creato. */
export async function decodeKbak(
  bytes: Uint8Array,
  code: string,
  currentSchemaVersion: number,
): Promise<BackupManifest> {
  const { header, prefix, body } = split(bytes);
  readKbakHeader(bytes, currentSchemaVersion);
  const key = await deriveKey(code, hexToBytes(header.salt), header.kdf);
  let plaintext: Uint8Array;
  try {
    plaintext = decrypt(key, hexToBytes(header.nonce), body, prefix);
  } catch {
    throw new KbakError('wrong_code_or_corrupted');
  }
  const manifest = JSON.parse(strFromU8(gunzipSync(plaintext))) as BackupManifest;
  if (tablesChecksum(manifest.tables) !== manifest.tablesSha256)
    throw new KbakError('checksum_mismatch');
  for (const [name, n] of Object.entries(manifest.counts))
    if ((manifest.tables[name]?.length ?? 0) !== n) throw new KbakError('checksum_mismatch');
  return manifest;
}
