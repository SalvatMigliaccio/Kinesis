const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Migrazioni SQL di drizzle-kit: moduli veri, così la cache si invalida quando cambiano.
config.resolver.sourceExts.push('sql');
config.transformer.babelTransformerPath = require.resolve('./scripts/metro-sql-transformer.js');

// Anteprima web (solo sviluppo): expo-sqlite sul web usa wa-sqlite (wasm) e richiede
// SharedArrayBuffer, quindi questi due header sul server di sviluppo (docs expo-sqlite SDK 58).
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};

module.exports = config;
