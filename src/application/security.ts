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
  DEFAULT_KDF,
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
  const kdf = deps.kdf ?? DEFAULT_KDF;

  async function readLockout(): Promise<LockoutState> {
    return (await readJson<LockoutState>(keyring, 'lockout')) ?? INITIAL_LOCKOUT;
  }

  async function matchesVerifier(code: string): Promise<boolean> {
    const verifier = await readJson<StoredDerivedKey>(keyring, 'code_verifier');
    if (!verifier) return false;
    const candidate = await deriveKey(code, hexToBytes(verifier.salt), verifier.kdf);
    return constantTimeEqual(candidate, hexToBytes(verifier.value));
  }

  async function storeCodeKeys(kind: AccessCodeKind, code: string, keyGeneration: number) {
    const verifier = await derive(code, kind, kdf, random);
    const backup: StoredBackupKey = { ...(await derive(code, kind, kdf, random)), keyGeneration };
    await keyring.set('code_verifier', JSON.stringify(verifier));
    await keyring.set('backup_key', JSON.stringify(backup));
  }

  return {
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
      if (await matchesVerifier(code)) {
        await keyring.set('lockout', JSON.stringify(INITIAL_LOCKOUT));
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
