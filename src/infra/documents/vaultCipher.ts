/** AES-256-GCM e SHA-256 nativi (expo-crypto SDK 58): anche i file da 25 MB non bloccano l'app. */
import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESSealedData,
  CryptoDigestAlgorithm,
  digest,
} from 'expo-crypto';

import { bytesToHex, hexToBytes } from '../security/crypto';
import type { VaultCipher } from './vault';

export const nativeVaultCipher: VaultCipher = {
  async seal(plain, keyHex) {
    const key = await AESEncryptionKey.import(keyHex, 'hex');
    const sealed = await aesEncryptAsync(plain, key);
    const [nonce, data] = await Promise.all([
      sealed.iv(),
      sealed.ciphertext({ includeTag: true, encoding: 'bytes' }),
    ]);
    return { nonce: bytesToHex(nonce as Uint8Array), data: data as Uint8Array };
  },
  async open(data, keyHex, nonceHex) {
    const key = await AESEncryptionKey.import(keyHex, 'hex');
    return aesDecryptAsync(AESSealedData.fromParts(hexToBytes(nonceHex), data), key);
  },
  async openBase64(data, keyHex, nonceHex) {
    const key = await AESEncryptionKey.import(keyHex, 'hex');
    return aesDecryptAsync(AESSealedData.fromParts(hexToBytes(nonceHex), data), key, {
      output: 'base64',
    });
  },
  async sha256(data) {
    return bytesToHex(
      new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, data as Uint8Array<ArrayBuffer>)),
    );
  },
};
