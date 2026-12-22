/**
 * Casi d'uso di accesso (RF-ACC-01…04, ADR-05).
 * Gerarchia delle chiavi: chiave del DB casuale; verificatore e chiave del backup derivati dal
 * codice con salt distinti. Il codice in chiaro non viene mai salvato.
 */
import {
  INITIAL_LOCKOUT,
  registerFailure,
  remainingBlockMs,
  validateAccessCode,
  type AccessCodeKind,
  type AccessCodeProblem,
  type LockoutState,
} from '../domain/security';
import type { Biometrics } from '../infra/security/biometrics';
import {
  bytesToHex,
  constantTimeEqual,
  preferredKdf,
  deriveKey,
  hexToBytes,
  KEY_BYTES,
  SALT_BYTES,
  type KdfParams,
  type RandomBytes,
} from '../infra/security/crypto';
import type { Keyring } from '../infra/security/keyring';

interface StoredDerivedKey {
  kind: AccessCodeKind;
  kdf: KdfParams;
  salt: string; // hex
  value: string; // hex
}

interface StoredBackupKey extends StoredDerivedKey {
  keyGeneration: number;
}

export interface SecurityDeps {
  keyring: Keyring;
  biometrics: Biometrics;
  random: RandomBytes;
  now: () => number;
  kdf?: KdfParams;
}

export type UnlockResult =
  | { ok: true; dbKey: string }
  | { ok: false; reason: 'wrong_code'; remainingBlockMs: number }
  | { ok: false; reason: 'blocked'; remainingBlockMs: number }
  | { ok: false; reason: 'not_configured' | 'biometrics_cancelled' | 'biometrics_failed' };

async function readJson<T>(
  keyring: Keyring,
  key: Parameters<Keyring['get']>[0],
): Promise<T | null> {
  const raw = await keyring.get(key);
  return raw == null ? null : (JSON.parse(raw) as T);
}

async function derive(code: string, kind: AccessCodeKind, kdf: KdfParams, random: RandomBytes) {
  const salt = random(SALT_BYTES);
  const value = await deriveKey(code, salt, kdf);
  return { kind, kdf, salt: bytesToHex(salt), value: bytesToHex(value) } satisfies StoredDerivedKey;
}

export function createSecurityService(deps: SecurityDeps) {
  const { keyring, biometrics, random, now } = deps;
  // Letto a ogni uso: nei test si fissa, sul dispositivo dipende dal modulo nativo.
  const kdf = () => deps.kdf ?? preferredKdf();

  async function readLockout(): Promise<LockoutState> {
    return (await readJson<LockoutState>(keyring, 'lockout')) ?? INITIAL_LOCKOUT;
  }

  async function matchesVerifier(code: string): Promise<StoredDerivedKey | null> {
    const verifier = await readJson<StoredDerivedKey>(keyring, 'code_verifier');
    if (!verifier) return null;
    const candidate = await deriveKey(code, hexToBytes(verifier.salt), verifier.kdf);
    return constantTimeEqual(candidate, hexToBytes(verifier.value)) ? verifier : null;
  }

  /**
   * Codici creati con i parametri precedenti (scrypt in JavaScript, lento sul dispositivo): dopo
   * uno sblocco riuscito verificatore e chiave del backup si rifanno con quelli attuali, a parità
   * di codice e di generazione. I backup già fatti si aprono comunque con il loro codice.
   */
  async function upgradeIfNeeded(code: string, verifier: StoredDerivedKey): Promise<void> {
    if (JSON.stringify(verifier.kdf) === JSON.stringify(kdf())) return;
    const previous = await readJson<StoredBackupKey>(keyring, 'backup_key');
    await storeCodeKeys(verifier.kind, code, previous?.keyGeneration ?? 1);
  }

  async function storeCodeKeys(kind: AccessCodeKind, code: string, keyGeneration: number) {
    const params = kdf();
    const [verifier, backupKey] = await Promise.all([
      derive(code, kind, params, random),
      derive(code, kind, params, random),
    ]);
    const backup: StoredBackupKey = { ...backupKey, keyGeneration };
    await keyring.set('code_verifier', JSON.stringify(verifier));
    await keyring.set('backup_key', JSON.stringify(backup));
  }

  /** Aggiornamento dei parametri in corso dopo lo sblocco (i test lo attendono). */
  let upgrading: Promise<void> = Promise.resolve();

  return {
    /** Termina quando l'eventuale aggiornamento dei parametri è salvato. */
    pendingUpgrade: () => upgrading,

    async isConfigured(): Promise<boolean> {
      return (await keyring.get('code_verifier')) != null && (await keyring.get('db_key')) != null;
    },

    async codeKind(): Promise<AccessCodeKind | null> {
      return (await readJson<StoredDerivedKey>(keyring, 'code_verifier'))?.kind ?? null;
    },

    /** Primo avvio: imposta il codice e genera la chiave del DB. Restituisce la chiave del DB. */
    async setupAccessCode(
      kind: AccessCodeKind,
      code: string,
    ): Promise<{ ok: true; dbKey: string } | { ok: false; problem: AccessCodeProblem }> {
      const problem = validateAccessCode(kind, code);
      if (problem) return { ok: false, problem };
      const dbKey = bytesToHex(random(KEY_BYTES));
      await storeCodeKeys(kind, code, 1);
      await keyring.set('db_key', dbKey);
      await keyring.set('lockout', JSON.stringify(INITIAL_LOCKOUT));
      return { ok: true, dbKey };
    },

    async unlockWithCode(code: string): Promise<UnlockResult> {
      const dbKey = await keyring.get('db_key');
      if (!dbKey) return { ok: false, reason: 'not_configured' };
      const lockout = await readLockout();
      const blocked = remainingBlockMs(lockout, now());
      if (blocked > 0) return { ok: false, reason: 'blocked', remainingBlockMs: blocked };
      const verifier = await matchesVerifier(code);
      if (verifier) {
        await keyring.set('lockout', JSON.stringify(INITIAL_LOCKOUT));
        upgrading = upgradeIfNeeded(code, verifier).catch(() => {
          // Riprova al prossimo sblocco: i dati salvati sono ancora quelli validi di prima.
        });
        return { ok: true, dbKey };
      }
      const next = registerFailure(lockout, now());
      await keyring.set('lockout', JSON.stringify(next));
      return { ok: false, reason: 'wrong_code', remainingBlockMs: remainingBlockMs(next, now()) };
    },

    async unlockWithBiometrics(promptMessage: string): Promise<UnlockResult> {
      const dbKey = await keyring.get('db_key');
      if (!dbKey) return { ok: false, reason: 'not_configured' };
      const outcome = await biometrics.authenticate(promptMessage);
      if (outcome === 'success') return { ok: true, dbKey };
      return {
        ok: false,
        reason: outcome === 'cancelled' ? 'biometrics_cancelled' : 'biometrics_failed',
      };
    },

    /** RF-ACC-04: richiede il codice attuale; ruota verificatore e chiave del backup. */
    async changeAccessCode(
      currentCode: string,
      kind: AccessCodeKind,
      newCode: string,
    ): Promise<
      { ok: true; keyGeneration: number } | { ok: false; problem: AccessCodeProblem | 'wrong_code' }
    > {
      await upgrading;
      if (!(await matchesVerifier(currentCode))) return { ok: false, problem: 'wrong_code' };
      const problem = validateAccessCode(kind, newCode);
      if (problem) return { ok: false, problem };
      const previous = await readJson<StoredBackupKey>(keyring, 'backup_key');
      const keyGeneration = (previous?.keyGeneration ?? 0) + 1;
      await storeCodeKeys(kind, newCode, keyGeneration);
      return { ok: true, keyGeneration };
    },

    /** Chiave del backup, per il backup automatico senza chiedere il codice (RNF-BAK-10). */
    async backupKey(): Promise<{
      key: Uint8Array;
      salt: Uint8Array;
      kdf: KdfParams;
      keyGeneration: number;
    } | null> {
      await upgrading;
      const stored = await readJson<StoredBackupKey>(keyring, 'backup_key');
      if (!stored) return null;
      return {
        key: hexToBytes(stored.value),
        salt: hexToBytes(stored.salt),
        kdf: stored.kdf,
        keyGeneration: stored.keyGeneration,
      };
    },
  };
}

export type SecurityService = ReturnType<typeof createSecurityService>;
