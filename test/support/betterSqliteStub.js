// Segnaposto: nei test si usa node:sqlite tramite test/support/nodeSqlite.ts.
module.exports = function BetterSqliteStub() {
  throw new Error('better-sqlite3 non è installato: usare createTestDatabase()');
};
