// Trasformatore Metro: i file .sql (migrazioni di drizzle-kit) diventano moduli che esportano
// il testo. A differenza di babel-plugin-inline-import, Metro tiene il .sql nel grafo delle
// dipendenze: se la migrazione cambia, la cache si invalida.
const upstream = require('@expo/metro-config/babel-transformer');

function toModule(src) {
  return `module.exports = ${JSON.stringify(src)};`;
}

module.exports = {
  ...upstream,
  transform(props) {
    if (props.filename.endsWith('.sql')) {
      return upstream.transform({ ...props, src: toModule(props.src) });
    }
    return upstream.transform(props);
  },
};
