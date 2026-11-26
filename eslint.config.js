// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Regole di confine tra livelli (docs/09-architettura.md §3).
const zone = (target, from, message) => ({ target, from, message });

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'drizzle/*', 'android/*', 'ios/*', '.expo/*'],
  },
  {
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            zone(
              './src/domain',
              './src/!(domain)/**/*',
              'Il dominio è puro: niente UI, dati o infrastruttura.',
            ),
            zone('./src/data', './src/features', 'Il livello dati non conosce la UI.'),
            zone('./src/data', './src/application', "Il livello dati non conosce i casi d'uso."),
            zone('./src/infra', './src/features', "L'infrastruttura non conosce la UI."),
            zone('./src/application', './src/features', "I casi d'uso non conoscono la UI."),
            zone(
              './src/features',
              './src/infra',
              "La UI passa dai casi d'uso per l'infrastruttura.",
            ),
          ],
        },
      ],
    },
  },
]);
