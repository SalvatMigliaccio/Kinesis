/** Tutti i testi dell'interfaccia (A-13). */
import type { AccessCodeProblem } from '../domain/security';

export const it = {
  app: { name: 'Kinesis' },
  lock: {
    title: 'Kinesis è bloccata',
    enterPin: 'Inserisci il PIN',
    enterPassword: 'Inserisci la password',
    unlock: 'Sblocca',
    useBiometrics: 'Usa impronta o volto',
    biometricsPrompt: 'Sblocca Kinesis',
    wrongCode: 'Codice errato.',
    blockedFor: (seconds: number) => `Troppi tentativi. Riprova tra ${seconds} secondi.`,
  },
  setup: {
    title: 'Benvenuta in Kinesis',
    intro:
      'Scegli il codice che proteggerà l’app. Lo stesso codice cifra anche i backup: se lo dimentichi, i backup non si potranno più aprire.',
    chooseKind: 'Tipo di codice',
    pin: 'PIN (almeno 6 cifre)',
    password: 'Password (consigliata)',
    code: 'Codice',
    confirm: 'Ripeti il codice',
    mismatch: 'I due codici non coincidono.',
    save: 'Continua',
    biometricsNote: 'Dopo potrai sbloccare l’app anche con impronta o volto.',
  },
  codeProblems: {
    pin_too_short: 'Il PIN deve avere almeno 6 cifre.',
    pin_not_numeric: 'Il PIN può contenere solo cifre.',
    pin_too_simple: 'PIN troppo semplice: evita cifre ripetute o in sequenza.',
    password_too_short: 'La password deve avere almeno 8 caratteri.',
    password_needs_letter_and_digit: 'La password deve contenere lettere e numeri.',
    password_too_common: 'Password troppo comune: scegline un’altra.',
  } satisfies Record<AccessCodeProblem, string>,
  error: {
    title: 'Si è verificato un errore',
    retry: 'Riprova',
  },
  webPreview: {
    banner:
      'Anteprima web di sviluppo: dati salvati nel browser NON cifrati, niente biometria. Usare solo dati di prova.',
  },
  home: {
    calendarSpike: 'Spike calendario (B)',
    diagnostics: 'Diagnostica (spike A e C)',
    lockNow: 'Blocca ora',
  },
} as const;
