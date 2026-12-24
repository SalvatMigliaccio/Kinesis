/** Anteprima web di sviluppo: il file cifrato dei convenzionati sta in localStorage. */
import type { ExternalFileStorage } from '../../application/externalStore';

const KEY = 'kinesis-external';

export const deviceExternalFile: ExternalFileStorage = {
  read() {
    const hex = globalThis.localStorage?.getItem(KEY);
    if (!hex) return null;
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  },
  write(bytes) {
    globalThis.localStorage?.setItem(
      KEY,
      Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
    );
  },
  remove() {
    globalThis.localStorage?.removeItem(KEY);
  },
};
