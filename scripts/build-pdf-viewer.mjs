// Genera assets/pdf/viewer.html (`npm run build:pdf-viewer`): pdf.js, decodificatori delle scansioni
// e font standard in un solo file, senza accessi alla rete. Da rilanciare quando si aggiorna
// pdfjs-dist o si modifica scripts/pdf-viewer/.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const lib = path.join(root, 'node_modules/pdfjs-dist');
const read = (p) => readFileSync(p, 'utf8');
// Dentro uno <script> la sequenza "</script" chiuderebbe il blocco.
const safe = (js) => js.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');

const resources = {};
const include = (dir, filter) => {
  for (const name of readdirSync(path.join(lib, dir)).filter(filter))
    resources[name] = readFileSync(path.join(lib, dir, name)).toString('base64');
};
include('wasm', (n) => ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm'].includes(n));
include('standard_fonts', (n) => /\.(pfb|ttf)$/.test(n));

const parts = {
  PDFJS: safe(read(path.join(lib, 'legacy/build/pdf.min.mjs'))),
  WORKER: safe(read(path.join(lib, 'legacy/build/pdf.worker.min.mjs'))),
  RESOURCES: JSON.stringify(resources),
  VIEWER: safe(read(path.join(root, 'scripts/pdf-viewer/viewer.js'))),
};
const html = read(path.join(root, 'scripts/pdf-viewer/template.html')).replace(
  /\/\*(PDFJS|WORKER|RESOURCES|VIEWER)\*\//g,
  (_, name) => parts[name],
);
mkdirSync(path.join(root, 'assets/pdf'), { recursive: true });
writeFileSync(path.join(root, 'assets/pdf/viewer.html'), html);
console.log(`assets/pdf/viewer.html: ${(html.length / 1e6).toFixed(1)} MB`);
