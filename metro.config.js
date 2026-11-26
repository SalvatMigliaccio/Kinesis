const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Migrazioni SQL di drizzle-kit (importate tramite babel-plugin-inline-import).
config.resolver.sourceExts.push('sql');

module.exports = config;
