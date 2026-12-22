/**
 * Strumenti di misura per gli spike A (dati) e C (crittografia) di M0.
 * Non fanno parte delle funzioni dell'app: la schermata che li usa sparirà dopo M0.
 */
import { and, count, gte, lt, sql } from 'drizzle-orm';

import { appointment, appointmentItem, patient, treatmentType } from '../data/schema';
import { bytesToHex, decrypt, deriveKey, encrypt, type KdfParams } from '../infra/security/crypto';
import { secureRandomBytes } from '../infra/platform/random';
import { requireDatabase } from './session';

async function timed<T>(fn: () => T | Promise<T>): Promise<{ ms: number; value: T }> {
  const start = performance.now();
  const value = await fn();
  return { ms: Math.round(performance.now() - start), value };
}

export function databaseInfo() {
  const { raw, cipherVersion, executor } = requireDatabase();
  const counts = raw.getFirstSync<{ patients: number; appointments: number }>(
    'SELECT (SELECT count(*) FROM patient) AS patients, (SELECT count(*) FROM appointment) AS appointments',
  );
  return {
    cipherVersion,
    schemaVersion: executor.getUserVersion(),
    patients: counts?.patients ?? 0,
    appointments: counts?.appointments ?? 0,
  };
}

/** Dataset sintetico di riferimento (RNF-PERF): 2.000 pazienti, 12.000 appuntamenti su 5 anni. */
export async function seedSyntheticData(patients = 2000, appointments = 12000) {
  const { db } = requireDatabase();
  return timed(() => {
    const now = new Date().toISOString();
    const id = () => bytesToHex(secureRandomBytes(16));
    db.transaction((tx) => {
      const treatmentId = id();
      tx.insert(treatmentType)
        .values({
          id: treatmentId,
          name: 'Seduta 45′',
          priceCents: 4500,
          usualDurationMin: 45,
          color: 'blue',
          createdAt: now,
          updatedAt: now,
        })
        .run();
      const patientIds: string[] = [];
      for (let i = 0; i < patients; i++) {
        const pid = id();
        patientIds.push(pid);
        tx.insert(patient)
          .values({
            id: pid,
            firstName: `Nome${i}`,
            lastName: `Cognome${i}`,
            searchKey: `cognome${i} nome${i}`,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      const start = Date.now() - 5 * 365 * 24 * 3600_000;
      const span = 5 * 365 * 24 * 3600_000;
      for (let i = 0; i < appointments; i++) {
        const aid = id();
        const begin = new Date(start + Math.floor((i / appointments) * span));
        begin.setMinutes(0, 0, 0);
        const end = new Date(begin.getTime() + 45 * 60_000);
        tx.insert(appointment)
          .values({
            id: aid,
            patientId: patientIds[i % patientIds.length]!,
            startAt: begin.toISOString(),
            endAt: end.toISOString(),
            status: 'done',
            createdAt: now,
            updatedAt: now,
          })
          .run();
        tx.insert(appointmentItem)
          .values({
            id: id(),
            appointmentId: aid,
            treatmentTypeId: treatmentId,
            dueCents: 4500,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
    });
    return databaseInfo();
  });
}

/** Query della finestra di una settimana, come la userà il calendario (RNF-PERF-02). */
export async function benchmarkWeekQuery() {
  const { db } = requireDatabase();
  const from = new Date();
  from.setDate(from.getDate() - 400);
  const to = new Date(from.getTime() + 7 * 24 * 3600_000);
  return timed(
    () =>
      db
        .select({ n: count() })
        .from(appointment)
        .where(
          and(
            gte(appointment.startAt, from.toISOString()),
            lt(appointment.startAt, to.toISOString()),
          ),
        )
        .get()?.n ?? 0,
  );
}

export async function benchmarkSearch(term = 'cognome1234') {
  const { db } = requireDatabase();
  return timed(
    () =>
      db
        .select({ n: count() })
        .from(patient)
        .where(sql`${patient.searchKey} LIKE ${'%' + term + '%'}`)
        .get()?.n ?? 0,
  );
}

export const KDF_CANDIDATES: { label: string; params: KdfParams }[] = [
  { label: 'PBKDF2 600k (in uso)', params: { algorithm: 'pbkdf2-sha256', iterations: 600_000 } },
  { label: 'PBKDF2 1M', params: { algorithm: 'pbkdf2-sha256', iterations: 1_000_000 } },
  { label: 'scrypt N=2^14', params: { algorithm: 'scrypt', N: 2 ** 14, r: 8, p: 1 } },
  { label: 'scrypt N=2^15', params: { algorithm: 'scrypt', N: 2 ** 15, r: 8, p: 1 } },
  { label: 'scrypt N=2^16', params: { algorithm: 'scrypt', N: 2 ** 16, r: 8, p: 1 } },
  { label: 'argon2id t=2 m=19MiB', params: { algorithm: 'argon2id', t: 2, m: 19 * 1024, p: 1 } },
  { label: 'argon2id t=3 m=64MiB', params: { algorithm: 'argon2id', t: 3, m: 64 * 1024, p: 1 } },
];

export async function benchmarkKdf(params: KdfParams) {
  return timed(() => deriveKey('Studio2026Fisio', secureRandomBytes(16), params));
}

/** AES-256-GCM su 5 MB, la dimensione massima prevista del backup (RNF-BAK-06). */
export async function benchmarkAead(sizeBytes = 5 * 1024 * 1024) {
  const key = secureRandomBytes(32);
  const data = new Uint8Array(sizeBytes);
  for (let i = 0; i < data.length; i += 65536)
    data.set(secureRandomBytes(Math.min(65536, data.length - i)), i);
  const enc = await timed(() => encrypt(key, data, secureRandomBytes));
  const dec = await timed(() => decrypt(key, enc.value.nonce, enc.value.ciphertext));
  return { encryptMs: enc.ms, decryptMs: dec.ms, ok: dec.value.length === data.length };
}
