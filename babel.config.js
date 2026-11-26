module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Le migrazioni SQL generate da drizzle-kit vengono incluse nel bundle come stringhe.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
