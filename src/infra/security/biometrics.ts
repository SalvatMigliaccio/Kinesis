import * as LocalAuthentication from 'expo-local-authentication';

export interface Biometrics {
  /** Vero se il dispositivo ha un sensore e almeno un'impronta o un volto registrati. */
  isAvailable(): Promise<boolean>;
  authenticate(promptMessage: string): Promise<'success' | 'cancelled' | 'failed'>;
}

export const deviceBiometrics: Biometrics = {
  async isAvailable() {
    const [hardware, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return hardware && enrolled;
  },
  async authenticate(promptMessage) {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Usa il codice',
      // Il fallback è il nostro codice, non il PIN del dispositivo.
      disableDeviceFallback: true,
    });
    if (result.success) return 'success';
    return result.error === 'user_cancel' ||
      result.error === 'system_cancel' ||
      result.error === 'app_cancel'
      ? 'cancelled'
      : 'failed';
  },
};
