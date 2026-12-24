/**
 * File cifrato degli appuntamenti esterni / convenzionati, nello spazio privato dell'app
 * (`document/external/`), separato dal database e dal vault dei documenti: non va nel backup e la
 * pulizia dei documenti non lo vede.
 */
import { Directory, File, Paths } from 'expo-file-system';

import type { ExternalFileStorage } from '../../application/externalStore';

const NAME = 'external.bin';

function dir(): Directory {
  const d = new Directory(Paths.document, 'external');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export const deviceExternalFile: ExternalFileStorage = {
  read() {
    const file = new File(dir(), NAME);
    return file.exists ? file.bytesSync() : null;
  },
  write(bytes) {
    // Scrittura in due tempi: un'interruzione non lascia mai un file a metà.
    const d = dir();
    const tmp = new File(d, `tmp-${NAME}`);
    if (tmp.exists) tmp.delete();
    tmp.create();
    tmp.writeSync(bytes);
    tmp.moveSync(new File(d, NAME), { overwrite: true });
  },
  remove() {
    const d = dir();
    for (const name of [NAME, `tmp-${NAME}`]) {
      const file = new File(d, name);
      if (file.exists) file.delete();
    }
  },
};
