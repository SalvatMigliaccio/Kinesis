// Trasformatore Jest: un file .sql diventa un modulo che esporta il suo testo.
// La cache di Jest usa il contenuto del file, quindi una migrazione modificata non resta vecchia.
const crypto = require('node:crypto');

module.exports = {
  process(src) {
    return { code: `module.exports = ${JSON.stringify(src)};` };
  },
  getCacheKey(src, filename) {
    return crypto.createHash('sha256').update(filename).update('\0').update(src).digest('hex');
  },
};
