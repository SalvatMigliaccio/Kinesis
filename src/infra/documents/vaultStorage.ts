/** File cifrati nello spazio privato dell'app, `document/vault/` (ADR-16). */
import { Directory, File, Paths } from 'expo-file-system';

import type { VaultStorage } from './vault';

function vaultDir(): Directory {
  const dir = new Directory(Paths.document, 'vault');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export const deviceVaultStorage: VaultStorage = {
  async write(name, bytes) {
    const dir = vaultDir();
    // Un'interruzione lascia solo un file `tmp-…`, tolto dalla pulizia all'avvio.
    const tmp = new File(dir, `tmp-${name}`);
    if (tmp.exists) tmp.delete();
    tmp.create();
    await tmp.write(bytes);
    const target = new File(dir, name);
    if (target.exists) target.delete();
    tmp.rename(name);
  },
  async read(name) {
    return new File(vaultDir(), name).bytes();
  },
  async size(name) {
    const file = new File(vaultDir(), name);
    return file.exists ? file.size : null;
  },
  async remove(name) {
    const file = new File(vaultDir(), name);
    if (file.exists) file.delete();
  },
  async list() {
    return vaultDir()
      .list()
      .filter((e): e is File => e instanceof File)
      .map((e) => e.name);
  },
};
