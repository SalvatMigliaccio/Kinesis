import { randomBytes } from '@noble/hashes/utils.js';

import type { Biometrics } from '../infra/security/biometrics';
import type { KdfParams } from '../infra/security/crypto';
import { memoryKeyring } from '../infra/security/keyring';
import { createSecurityService } from './security';

// Parametri leggeri per i test: la robustezza reale si misura nello spike C.
const FAST_KDF: KdfParams = { algorithm: 'scrypt', N: 2 ** 4, r: 1, p: 1 };

function setup(biometricOutcome: Awaited<ReturnType<Biometrics['authenticate']>> = 'success') {
  let clock = 1_000_000;
  const keyring = memoryKeyring();
  const service = createSecurityService({
    keyring,
    biometrics: { isAvailable: async () => true, authenticate: async () => biometricOutcome },
    random: (n) => randomBytes(n),
    now: () => clock,
    kdf: FAST_KDF,
  });
  return { service, keyring, advance: (ms: number) => (clock += ms) };
}

describe('servizio di sicurezza', () => {
  it('configura il codice, genera la chiave del DB e non salva il codice in chiaro', async () => {
    const { service, keyring } = setup();
    const result = await service.setupAccessCode('pin', '274915');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.dbKey).toMatch(/^[0-9a-f]{64}$/);
    expect(await service.isConfigured()).toBe(true);
    for (const key of ['code_verifier', 'backup_key', 'db_key'] as const) {
      expect(await keyring.get(key)).not.toContain('274915');
    }
  });

  it('rifiuta un PIN banale', async () => {
    const { service } = setup();
    expect(await service.setupAccessCode('pin', '123456')).toEqual({
      ok: false,
      problem: 'pin_too_simple',
    });
    expect(await service.isConfigured()).toBe(false);
  });

  it('sblocca con il codice corretto e restituisce la stessa chiave del DB', async () => {
    const { service } = setup();
    const setupResult = await service.setupAccessCode('password', 'Studio2026Fisio');
    const unlock = await service.unlockWithCode('Studio2026Fisio');
    expect(unlock).toEqual({ ok: true, dbKey: setupResult.ok ? setupResult.dbKey : '' });
  });

  it('blocca dopo 5 errori e riparte dopo l’attesa', async () => {
    const { service, advance } = setup();
    await service.setupAccessCode('pin', '274915');
    for (let i = 0; i < 4; i++) {
      expect(await service.unlockWithCode('999999')).toMatchObject({
        reason: 'wrong_code',
        remainingBlockMs: 0,
      });
    }
    expect(await service.unlockWithCode('999999')).toMatchObject({
      reason: 'wrong_code',
      remainingBlockMs: 30_000,
    });
    expect(await service.unlockWithCode('274915')).toMatchObject({ reason: 'blocked' });
    advance(30_001);
    expect(await service.unlockWithCode('274915')).toMatchObject({ ok: true });
  });

  it('sblocca con la biometria e gestisce l’annullamento', async () => {
    const ok = setup('success');
    await ok.service.setupAccessCode('pin', '274915');
    expect(await ok.service.unlockWithBiometrics('Sblocca')).toMatchObject({ ok: true });

    const cancelled = setup('cancelled');
    await cancelled.service.setupAccessCode('pin', '274915');
    expect(await cancelled.service.unlockWithBiometrics('Sblocca')).toEqual({
      ok: false,
      reason: 'biometrics_cancelled',
    });
  });

  it('cambia il codice: ruota la chiave del backup, non la chiave del DB', async () => {
    const { service, keyring } = setup();
    const first = await service.setupAccessCode('pin', '274915');
    const backupBefore = await service.backupKey();
    expect(await service.changeAccessCode('000000', 'password', 'Studio2026Fisio')).toEqual({
      ok: false,
      problem: 'wrong_code',
    });
    expect(await service.changeAccessCode('274915', 'password', 'Studio2026Fisio')).toEqual({
      ok: true,
      keyGeneration: 2,
    });
    const backupAfter = await service.backupKey();
    expect(backupAfter?.keyGeneration).toBe(2);
    expect(Buffer.from(backupAfter!.key).equals(Buffer.from(backupBefore!.key))).toBe(false);
    expect(await keyring.get('db_key')).toBe(first.ok ? first.dbKey : null);
    expect(await service.unlockWithCode('Studio2026Fisio')).toMatchObject({ ok: true });
    expect(await service.codeKind()).toBe('password');
  });

  it('i codici creati con scrypt passano a PBKDF2 al primo sblocco riuscito', async () => {
    const keyring = memoryKeyring();
    const base = {
      keyring,
      biometrics: { isAvailable: async () => false, authenticate: async () => 'failed' as const },
      random: (n: number) => randomBytes(n),
      now: () => 1_000_000,
    };
    const before = createSecurityService({ ...base, kdf: FAST_KDF });
    const created = await before.setupAccessCode('password', 'Studio2026Fisio');
    const oldBackupKey = await before.backupKey();
    const PBKDF2: KdfParams = { algorithm: 'pbkdf2-sha256', iterations: 1000 };
    const after = createSecurityService({ ...base, kdf: PBKDF2 });
    const verifierKdf = async () =>
      (JSON.parse((await keyring.get('code_verifier'))!) as { kdf: KdfParams }).kdf;

    // Un codice errato non cambia nulla.
    expect(await after.unlockWithCode('Sbagliato2026')).toMatchObject({ reason: 'wrong_code' });
    await after.pendingUpgrade();
    expect(await verifierKdf()).toEqual(FAST_KDF);

    expect(await after.unlockWithCode('Studio2026Fisio')).toEqual({
      ok: true,
      dbKey: created.ok ? created.dbKey : '',
    });
    await after.pendingUpgrade();
    expect(await verifierKdf()).toEqual(PBKDF2);
    const newBackupKey = await after.backupKey();
    expect(newBackupKey).toMatchObject({ kdf: PBKDF2, keyGeneration: oldBackupKey!.keyGeneration });
    // Lo sblocco successivo usa i nuovi parametri.
    expect(await after.unlockWithCode('Studio2026Fisio')).toMatchObject({ ok: true });
    expect(await after.unlockWithCode('Sbagliato2026')).toMatchObject({ reason: 'wrong_code' });
  });
});
