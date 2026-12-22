import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import { deriveKey } from './crypto';
// eslint-disable-next-line import/no-duplicates
import { pbkdf2Sha256 } from './pbkdf2';
// La variante web si importa di proposito accanto a quella del dispositivo, per confrontarle.
// eslint-disable-next-line import/no-duplicates
import { pbkdf2Sha256 as webPbkdf2 } from './pbkdf2.web';

describe('PBKDF2-HMAC-SHA256', () => {
  it('rispetta il vettore di prova di RFC 7914 §11', async () => {
    const key = await pbkdf2Sha256('passwd', utf8ToBytes('salt'), 1, 64);
    expect(bytesToHex(key)).toBe(
      '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc' +
        '49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783',
    );
  });

  it('WebCrypto (anteprima web) e @noble danno la stessa chiave, anche con gli accenti', async () => {
    const salt = new Uint8Array(16).fill(7);
    const params = { algorithm: 'pbkdf2-sha256', iterations: 1000 } as const;
    const fromNoble = await deriveKey('Perché-2026', salt, params);
    const password = bytesToHex(utf8ToBytes('Perché-2026'.normalize('NFC')));
    expect(bytesToHex(await webPbkdf2(password, salt, 1000, 32))).toBe(bytesToHex(fromNoble));
    // La forma della "é" (composta o no) non cambia la chiave.
    expect(bytesToHex(await deriveKey('Perche\u0301-2026', salt, params))).toBe(
      bytesToHex(fromNoble),
    );
  });
});
