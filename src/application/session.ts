/**
 * Sessione dell'app: stato di blocco e connessione al database (docs/09-architettura.md §8.2).
 * Store vanilla (senza React), usato dalla UI tramite `useSession`.
 */
import { createStore } from 'zustand/vanilla';

import {
  closeDatabase,
  isWebDevPreview,
  migrations,
  openEncryptedDatabase,
  type OpenDatabase,
} from '../data/db';
import { migrateTo } from '../data/migrator';
import type { AccessCodeKind, AccessCodeProblem } from '../domain/security';
import { deviceExternalFile } from '../infra/external/externalFile';
import { deviceBiometrics } from '../infra/security/biometrics';
import { secureStoreKeyring } from '../infra/security/keyring';
import { secureRandomBytes } from '../infra/platform/random';
import { externalKeyFromDbKey, openExternalStore, type ExternalStore } from './externalStore';
import { createSecurityService, type UnlockResult } from './security';

export type SessionStatus = 'starting' | 'needs_setup' | 'locked' | 'unlocked' | 'error';

export interface SessionState {
  status: SessionStatus;
  database: OpenDatabase | null;
  /** Convenzionati: archivio cifrato separato dal database, in memoria solo ad app sbloccata. */
  externalStore: ExternalStore | null;
  errorMessage: string | null;
  biometricsAvailable: boolean;
  codeKind: AccessCodeKind | null;
  /** Ultima interazione (ms), per il blocco per inattività. */
  lastActivityAt: number;
  lockTimeoutMs: number;
}

/** Vero nell'anteprima web di sviluppo: dati non cifrati, nessuna biometria. */
export const webDevPreview = isWebDevPreview;

const WEB_PREVIEW_HINT =
  'Anteprima web aperta dall’indirizzo sbagliato. Avvia "npm run web:preview" e apri http://localhost:8082 (la porta 8081 di Expo non basta per il database nel browser).';

export const DEFAULT_LOCK_TIMEOUT_MS = 5 * 60_000;
export const BACKGROUND_GRACE_MS = 30_000;

export const security = createSecurityService({
  keyring: secureStoreKeyring,
  biometrics: deviceBiometrics,
  random: secureRandomBytes,
  now: () => Date.now(),
});

export const sessionStore = createStore<SessionState>(() => ({
  status: 'starting',
  database: null,
  externalStore: null,
  errorMessage: null,
  biometricsAvailable: false,
  codeKind: null,
  lastActivityAt: Date.now(),
  lockTimeoutMs: DEFAULT_LOCK_TIMEOUT_MS,
}));

function openAndMigrate(dbKey: string): OpenDatabase {
  const open = openEncryptedDatabase(dbKey);
  try {
    // TODO(M3): backup locale pre-migrazione se ci sono migrazioni in sospeso (RNF-BAK-08).
    migrateTo(open.executor, migrations);
    return open;
  } catch (error) {
    closeDatabase(open);
    throw error;
  }
}

function enterUnlocked(dbKey: string) {
  try {
    const database = openAndMigrate(dbKey);
    const externalStore = openExternalStore(
      deviceExternalFile,
      externalKeyFromDbKey(dbKey),
      secureRandomBytes,
    );
    sessionStore.setState({
      status: 'unlocked',
      database,
      externalStore,
      errorMessage: null,
      lastActivityAt: Date.now(),
    });
  } catch (error) {
    sessionStore.setState({
      status: 'error',
      database: null,
      externalStore: null,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Selettori di file, condivisione e simili in corso: aprono un'altra app sopra la nostra. */
let externalActivities = 0;

export const session = {
  /**
   * Scegliere un file da Drive può richiedere più dei 30 secondi concessi in background: finché
   * dura l'operazione avviata dall'utente vale il tempo di inattività, poi si torna alla regola
   * normale.
   */
  async duringExternalActivity<T>(run: () => Promise<T>): Promise<T> {
    externalActivities++;
    try {
      return await run();
    } finally {
      externalActivities--;
      session.touch();
    }
  },

  /** Quanto si può restare in background prima del blocco. */
  backgroundGraceMs(): number {
    return externalActivities > 0 ? sessionStore.getState().lockTimeoutMs : BACKGROUND_GRACE_MS;
  },

  async start() {
    // Nel browser il database (wa-sqlite) richiede l'isolamento cross-origin: lo dà solo il proxy
    // di `npm run web:preview` (porta 8082), non il server di Expo sulla 8081.
    if (isWebDevPreview && !(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated) {
      sessionStore.setState({ status: 'error', errorMessage: WEB_PREVIEW_HINT });
      return;
    }
    try {
      const [configured, biometricsAvailable, codeKind] = await Promise.all([
        security.isConfigured(),
        deviceBiometrics.isAvailable(),
        security.codeKind(),
      ]);
      sessionStore.setState({
        status: configured ? 'locked' : 'needs_setup',
        biometricsAvailable,
        codeKind,
      });
    } catch (error) {
      sessionStore.setState({ status: 'error', errorMessage: String(error) });
    }
  },

  async setup(kind: AccessCodeKind, code: string): Promise<AccessCodeProblem | null> {
    const result = await security.setupAccessCode(kind, code);
    if (!result.ok) return result.problem;
    sessionStore.setState({ codeKind: kind });
    enterUnlocked(result.dbKey);
    return null;
  },

  async unlockWithCode(code: string): Promise<UnlockResult> {
    const result = await security.unlockWithCode(code);
    if (result.ok) enterUnlocked(result.dbKey);
    return result;
  },

  async unlockWithBiometrics(prompt: string): Promise<UnlockResult> {
    const result = await security.unlockWithBiometrics(prompt);
    if (result.ok) enterUnlocked(result.dbKey);
    return result;
  },

  lock() {
    const { database, status } = sessionStore.getState();
    if (status !== 'unlocked') return;
    closeDatabase(database);
    sessionStore.setState({ status: 'locked', database: null, externalStore: null });
  },

  touch() {
    sessionStore.setState({ lastActivityAt: Date.now() });
  },

  /** Da chiamare periodicamente: blocca se l'inattività supera il timeout. */
  checkInactivity(now = Date.now()) {
    const { status, lastActivityAt, lockTimeoutMs } = sessionStore.getState();
    if (status === 'unlocked' && now - lastActivityAt >= lockTimeoutMs) session.lock();
  },
};

/** Archivio dei convenzionati; come il database, solo dietro il gate di sblocco. */
export function requireExternalStore(): ExternalStore {
  const { externalStore } = sessionStore.getState();
  if (!externalStore) throw new Error('Archivio non disponibile: app bloccata');
  return externalStore;
}

/** Database aperto; da usare solo nelle schermate dietro il gate di sblocco. */
export function requireDatabase(): OpenDatabase {
  const { database } = sessionStore.getState();
  if (!database) throw new Error('Database non disponibile: app bloccata');
  return database;
}
