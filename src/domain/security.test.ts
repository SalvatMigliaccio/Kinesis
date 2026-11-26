import {
  INITIAL_LOCKOUT,
  lockoutDelayMs,
  registerFailure,
  remainingBlockMs,
  validateAccessCode,
} from './security';

describe('validateAccessCode', () => {
  it.each([
    ['12345', 'pin_too_short'],
    ['12a456', 'pin_not_numeric'],
    ['000000', 'pin_too_simple'],
    ['123456', 'pin_too_simple'],
    ['654321', 'pin_too_simple'],
    ['890123', 'pin_too_simple'],
    ['121212', 'pin_too_simple'],
    ['123123', 'pin_too_simple'],
  ])('PIN %s → %s', (pin, problem) => {
    expect(validateAccessCode('pin', pin)).toBe(problem);
  });

  it('accetta un PIN non banale', () => {
    expect(validateAccessCode('pin', '274915')).toBeNull();
  });

  it.each([
    ['abc123', 'password_too_short'],
    ['soloLettere', 'password_needs_letter_and_digit'],
    ['12345678', 'password_needs_letter_and_digit'],
    ['Password123', 'password_too_common'],
  ])('password %s → %s', (password, problem) => {
    expect(validateAccessCode('password', password)).toBe(problem);
  });

  it('accetta una password robusta', () => {
    expect(validateAccessCode('password', 'Studio2026Fisio')).toBeNull();
  });
});

describe('blocco dopo tentativi errati', () => {
  it('non blocca fino al quarto errore, poi attende in modo crescente', () => {
    expect([1, 2, 3, 4].map(lockoutDelayMs)).toEqual([0, 0, 0, 0]);
    expect(lockoutDelayMs(5)).toBe(30_000);
    expect(lockoutDelayMs(6)).toBe(60_000);
    expect(lockoutDelayMs(7)).toBe(300_000);
    expect(lockoutDelayMs(20)).toBe(900_000);
  });

  it('calcola il tempo residuo', () => {
    let state = INITIAL_LOCKOUT;
    for (let i = 0; i < 5; i++) state = registerFailure(state, 1_000);
    expect(remainingBlockMs(state, 1_000)).toBe(30_000);
    expect(remainingBlockMs(state, 40_000)).toBe(0);
  });
});
