/**
 * Archivio degli appuntamenti esterni / convenzionati, **fuori dal database** di Kinesis: un
 * piccolo file cifrato (AES-256-GCM) con una chiave ricavata da quella del database, quindi
 * leggibile solo ad app sbloccata. In memoria finché l'app è sbloccata; ogni modifica riscrive il
 * file intero in un colpo solo (o tutto o niente). Quando non resta nessun appuntamento il file
 * si elimina. Niente backup, niente storico, niente log.
 */
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

import type { ExternalAppointment } from '../domain/externalAppointments';
import {
  decrypt,
  encrypt,
  hexToBytes,
  NONCE_BYTES,
  utf8ToBytes,
  type RandomBytes,
} from '../infra/security/crypto';

/** Dove finisce il file cifrato (disco del dispositivo; in memoria nei test). */
export interface ExternalFileStorage {
  read(): Uint8Array | null;
  /** Scrittura atomica: file temporaneo e poi sostituzione. */
  write(bytes: Uint8Array): void;
  remove(): void;
}

export interface ExternalStore {
  /** Tutti gli appuntamenti esterni, in ordine di inizio. */
  all(): readonly ExternalAppointment[];
  /** Sostituisce l'elenco e lo salva. Se il salvataggio fallisce, l'elenco resta com'era. */
  replace(next: readonly ExternalAppointment[]): void;
}

const INFO = utf8ToBytes('kinesis/external-appointments/v1');
const FORMAT = 1;

/** Chiave del file: HKDF-SHA256 dalla chiave del database, separata per scopo. */
export function externalKeyFromDbKey(dbKeyHex: string): Uint8Array {
  return hkdf(sha256, hexToBytes(dbKeyHex), undefined, INFO, 32);
}

const byStart = (a: ExternalAppointment, b: ExternalAppointment) =>
  a.startAt.localeCompare(b.startAt) || a.id.localeCompare(b.id);

function isAppointment(x: unknown): x is ExternalAppointment {
  const a = x as ExternalAppointment;
  return (
    typeof a?.id === 'string' &&
    typeof a.startAt === 'string' &&
    typeof a.endAt === 'string' &&
    (a.note === null || typeof a.note === 'string') &&
    (a.cycleId === null || typeof a.cycleId === 'string') &&
    (a.sessionNumber === null || typeof a.sessionNumber === 'number') &&
    (a.sessionTotal === null || typeof a.sessionTotal === 'number')
  );
}

/**
 * Apre l'archivio leggendo il file. Un file illeggibile (chiave diversa dopo un ripristino su un
 * altro dispositivo, file alterato) non blocca l'app: si riparte da vuoto e lo si elimina.
 */
export function openExternalStore(
  storage: ExternalFileStorage,
  key: Uint8Array,
  random: RandomBytes,
): ExternalStore {
  let items: ExternalAppointment[] = [];
  let bytes: Uint8Array | null = null;
  try {
    bytes = storage.read();
  } catch {
    bytes = null;
  }
  if (bytes) {
    try {
      const plain = decrypt(key, bytes.slice(0, NONCE_BYTES), bytes.slice(NONCE_BYTES));
      const parsed = JSON.parse(new TextDecoder().decode(plain)) as { v: number; items: unknown[] };
      if (parsed.v !== FORMAT || !Array.isArray(parsed.items)) throw new Error('format');
      items = parsed.items.filter(isAppointment).sort(byStart);
    } catch {
      storage.remove();
      items = [];
    }
  }
  return {
    all: () => items,
    replace(next) {
      const sorted = [...next].sort(byStart);
      if (sorted.length === 0) storage.remove();
      else {
        const plain = utf8ToBytes(JSON.stringify({ v: FORMAT, items: sorted }));
        const { nonce, ciphertext } = encrypt(key, plain, random);
        const out = new Uint8Array(nonce.length + ciphertext.length);
        out.set(nonce);
        out.set(ciphertext, nonce.length);
        storage.write(out);
      }
      items = sorted;
    },
  };
}
