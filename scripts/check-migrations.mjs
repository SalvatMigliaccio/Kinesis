// Verifica che le migrazioni già rilasciate non siano state modificate (RNF-INT, ADR-13).
// Uso: `node scripts/check-migrations.mjs` (CI) · `node scripts/check-migrations.mjs --release`
// (prima di ogni APK: registra come rilasciate tutte le migrazioni presenti).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'drizzle';
const registry = join(dir, 'released.json');
const released = existsSync(registry) ? JSON.parse(readFileSync(registry, 'utf8')) : {};
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const hash = (f) =>
  createHash('sha256')
    .update(readFileSync(join(dir, f)))
    .digest('hex');

if (process.argv.includes('--release')) {
  for (const f of files) released[f] ??= hash(f);
  writeFileSync(registry, JSON.stringify(released, null, 2) + '\n');
  console.log(`Migrazioni rilasciate: ${Object.keys(released).length}`);
  process.exit(0);
}

const problems = [];
for (const [file, expected] of Object.entries(released)) {
  if (!files.includes(file)) problems.push(`${file}: rilasciata ma eliminata`);
  else if (hash(file) !== expected) problems.push(`${file}: modificata dopo il rilascio`);
}
if (problems.length > 0) {
  console.error('Migrazioni rilasciate non valide:\n' + problems.join('\n'));
  process.exit(1);
}
console.log(
  `OK: ${Object.keys(released).length} migrazioni rilasciate invariate, ${files.length} totali.`,
);
