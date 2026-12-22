/**
 * Modulo nativo locale: PBKDF2-HMAC-SHA256 del sistema. `null` dove non c'è (web, test, build
 * precedenti a questo modulo): chi lo usa ripiega su un'altra implementazione.
 */
import { requireOptionalNativeModule } from 'expo';

interface KinesisKdfModule {
  pbkdf2Sha256(
    password: string,
    saltHex: string,
    iterations: number,
    keyLength: number,
  ): Promise<string>;
}

export const nativeKdf = requireOptionalNativeModule<KinesisKdfModule>('KinesisKdf');
