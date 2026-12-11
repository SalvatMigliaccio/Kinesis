const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Migrazioni SQL di drizzle-kit: moduli veri, così la cache si invalida quando cambiano.
config.resolver.sourceExts.push('sql');
config.transformer.babelTransformerPath = require.resolve('./scripts/metro-sql-transformer.js');

module.exports = config;
