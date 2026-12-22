/**
 * Formato del file di backup `.kbak` (ADR-06, ADR-17, docs/09-architettura.md §9.1).
 *
 *   "KINESISBK" (9 byte) | lunghezza intestazione (4 byte, big endian) | intestazione JSON (UTF-8)
 *   | testo cifrato AES-256-GCM (con tag) | file del vault, uno dopo l'altro
 *
 * L'intestazione è in chiaro, ma è inclusa nei dati autenticati (AAD): alterarla fa fallire la
 * decifratura. Il contenuto cifrato è il manifesto JSON compresso con gzip.
 * I documenti seguono così come sono nel vault, già cifrati con la loro chiave, che sta nel
 * manifesto: si copiano uno alla volta, senza tenere in memoria l'intero backup. Nome, dimensione e
 * hash di ognuno sono nell'elenco `blobs` del manifesto, nello stesso ordine.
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
  /** Byte del testo cifrato; dopo iniziano i documenti. Senza, arriva alla fine del file. */
  bodyLength?: number;
}

/** Un file del vault incluso nel backup. */
export interface BackupBlob {
  file: string;
  size: number;
  /** Hash del file cifrato; `null` per le miniature, controllate solo dal tag GCM. */
  sha256: string | null;
}

/** Contenuto cifrato del backup. */
export interface BackupManifest {
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  counts: Record<string, number>;
  tables: Record<string, Record<string, unknown>[]>;
  blobs: BackupBlob[];
  /** SHA-256 di `tables` serializzato, controllato al ripristino. */
  tablesSha256: string;
}

export type KbakErrorCode =
  | 'not_a_backup'
  | 'format_unsupported'
  | 'schema_newer'
  | 'truncated'
  | 'wrong_code_or_corrupted'
  | 'checksum_mismatch';

export class KbakError extends Error {
  constructor(public readonly code: KbakErrorCode) {
    super(code);
  }
}

const GCM_TAG_BYTES = 16;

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
    bodyLength: plaintext.length + GCM_TAG_BYTES,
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
  const bodyEnd = header.bodyLength === undefined ? bytes.length : end + header.bodyLength;
  return { header, prefix: bytes.subarray(0, end), body: bytes.subarray(end, bodyEnd) };
}

/** Lettura a pezzi di un file di backup, che con i documenti può superare 1 GB. */
export interface ByteSource {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export function bytesSource(bytes: Uint8Array): ByteSource {
  return {
    size: bytes.length,
    read: async (offset, length) => bytes.subarray(offset, offset + length),
  };
}

const MAX_HEADER_BYTES = 64 * 1024;

/** Legge intestazione e manifesto cifrato, senza i documenti che seguono. */
export async function readKbakHead(source: ByteSource): Promise<Uint8Array> {
  const start = KBAK_MAGIC.length + 4;
  const first = await source.read(0, Math.min(source.size, start));
  if (first.length < start || strFromU8(first.subarray(0, KBAK_MAGIC.length)) !== KBAK_MAGIC)
    throw new KbakError('not_a_backup');
  const headerLen = new DataView(first.buffer, first.byteOffset).getUint32(KBAK_MAGIC.length);
  if (headerLen > MAX_HEADER_BYTES || start + headerLen > source.size)
    throw new KbakError('not_a_backup');
  const { header } = split(await source.read(0, start + headerLen));
  const length = header.bodyLength ?? source.size - start - headerLen;
  if (!Number.isInteger(length) || length < 0 || start + headerLen + length > source.size)
    throw new KbakError('truncated');
  return source.read(0, start + headerLen + length);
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
