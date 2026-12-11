/** Anteprima web: nessuna biometria (expo-local-authentication non supporta il web). */
import type { Biometrics } from './biometrics';

export type { Biometrics } from './biometrics';

export const deviceBiometrics: Biometrics = {
  isAvailable: async () => false,
  authenticate: async () => 'failed',
};
