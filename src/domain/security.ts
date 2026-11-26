/**
 * Regole sul codice di accesso e sui tentativi errati (RF-ACC-01, RF-ACC-02).
 * Funzioni pure: nessun accesso a storage, orologio o piattaforma.
 */

export type AccessCodeKind = 'pin' | 'password';

export type AccessCodeProblem =
  | 'pin_too_short'
  | 'pin_not_numeric'
  | 'pin_too_simple'
  | 'password_too_short'
  | 'password_needs_letter_and_digit'
  | 'password_too_common';

export const PIN_MIN_LENGTH = 6;
export const PASSWORD_MIN_LENGTH = 8;

/** Password molto comuni (estratto); confronto senza maiuscole. */
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'qwerty123',
  'qwertyuiop',
  'abc12345',
  'abcd1234',
  'iloveyou1',
  'admin123',
  'welcome1',
  'passw0rd',
  'ciao1234',
  'amore123',
  'juventus1',
  'napoli123',
  'forzainter1',
  'milan1899',
  '1q2w3e4r',
  'asdf1234',
  'zxcv1234',
]);

function isMonotonicSequence(digits: string): boolean {
  const step = Number(digits[1]) - Number(digits[0]);
  if (step !== 1 && step !== -1) return false;
  for (let i = 1; i < digits.length; i++) {
    const diff = (Number(digits[i]) - Number(digits[i - 1]) + 10) % 10;
    if (diff !== (step + 10) % 10) return false;
  }
  return true;
}

function isRepeatedPattern(digits: string): boolean {
  for (let size = 1; size <= digits.length / 2; size++) {
    if (digits.length % size !== 0) continue;
    const unit = digits.slice(0, size);
    if (unit.repeat(digits.length / size) === digits) return true;
  }
  return false;
}

export function validateAccessCode(kind: AccessCodeKind, code: string): AccessCodeProblem | null {
  if (kind === 'pin') {
    if (!/^\d*$/.test(code)) return 'pin_not_numeric';
    if (code.length < PIN_MIN_LENGTH) return 'pin_too_short';
    if (isRepeatedPattern(code) || isMonotonicSequence(code)) return 'pin_too_simple';
    return null;
  }
  if (code.length < PASSWORD_MIN_LENGTH) return 'password_too_short';
  if (!/[A-Za-zÀ-ÿ]/.test(code) || !/\d/.test(code)) return 'password_needs_letter_and_digit';
  if (COMMON_PASSWORDS.has(code.toLowerCase())) return 'password_too_common';
  return null;
}

export interface LockoutState {
  consecutiveFailures: number;
  /** Istante (ms epoch) prima del quale non si accettano tentativi. */
  blockedUntil: number;
}

export const INITIAL_LOCKOUT: LockoutState = { consecutiveFailures: 0, blockedUntil: 0 };

/** Attesa dopo l'n-esimo errore consecutivo: nessuna fino a 4, poi 30 s, 1 min, 5 min, 15 min… */
export function lockoutDelayMs(consecutiveFailures: number): number {
  if (consecutiveFailures < 5) return 0;
  const steps = [30_000, 60_000, 300_000, 900_000];
  return steps[Math.min(consecutiveFailures - 5, steps.length - 1)] ?? 900_000;
}

export function registerFailure(state: LockoutState, nowMs: number): LockoutState {
  const consecutiveFailures = state.consecutiveFailures + 1;
  return { consecutiveFailures, blockedUntil: nowMs + lockoutDelayMs(consecutiveFailures) };
}

export function remainingBlockMs(state: LockoutState, nowMs: number): number {
  return Math.max(0, state.blockedUntil - nowMs);
}
