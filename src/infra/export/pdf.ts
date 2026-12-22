/**
 * PDF A4 minimo con una tabella a due colonne (RF-REP-06 CA4): intestazione, righe, subtotali in
 * grassetto e numeri di pagina. Usa i caratteri standard Helvetica (nessun font incluso) con la
 * codifica WinAnsi, che comprende lettere accentate ed €.
 */
import { strToU8, zlibSync } from 'fflate';

export interface PdfRow {
  text: string;
  amount: string;
  bold?: boolean;
  /** Linea sopra la riga (subtotali e totale). */
  rule?: boolean;
}

export interface PdfTable {
  heading: string;
  lines: string[];
  columns: [string, string];
  rows: readonly PdfRow[];
}

const PAGE = { width: 595.28, height: 841.89, margin: 50 };
const ROW = 17;
const SIZE = 10;

/** Caratteri fuori da Latin-1 che WinAnsi codifica in 0x80–0x9F. */
const WIN_ANSI: Record<string, number> = {
  '€': 0x80,
  '‚': 0x82,
  '„': 0x84,
  '…': 0x85,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  š: 0x9a,
  Š: 0x8a,
  ž: 0x9e,
  Ž: 0x8e,
  Œ: 0x8c,
  œ: 0x9c,
};

function encode(text: string): number[] {
  return [...text.normalize('NFC')].map((ch) => {
    const code = ch.charCodeAt(0);
    if (WIN_ANSI[ch] !== undefined) return WIN_ANSI[ch];
    if (code >= 0x20 && code <= 0x7e) return code;
    if (code >= 0xa0 && code <= 0xff) return code;
    return 0x3f; // '?'
  });
}

/** Stringa PDF letterale in esadecimale: nessun problema con parentesi e barre. */
const pdfString = (text: string) =>
  `<${encode(text)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')}>`;

/**
 * Larghezze Helvetica (unità di 1/1000 della dimensione) per allineare a destra gli importi; per
 * le lettere si usa una media, sufficiente a non far sbordare i nomi lunghi.
 */
function textWidth(text: string, size: number): number {
  let units = 0;
  for (const ch of text) {
    if (/[0-9€]/.test(ch)) units += 556;
    else if (/[ .,\u00a0]/.test(ch)) units += 278;
    else if (ch === '-' || ch === '(' || ch === ')' || ch === '/' || ch === ':') units += 300;
    else if (/[iljtf]/.test(ch)) units += 260;
    else if (/[a-zàèéìòù]/.test(ch)) units += 530;
    else units += 680;
  }
  return (units * size) / 1000;
}

function fit(text: string, max: number, size: number): string {
  if (textWidth(text, size) <= max) return text;
  let out = text;
  while (out.length > 1 && textWidth(`${out}…`, size) > max) out = out.slice(0, -1);
  return `${out}…`;
}

export function buildPdf(
  table: PdfTable,
  footer: (page: number, pages: number) => string,
): Uint8Array {
  const left = PAGE.margin;
  const right = PAGE.width - PAGE.margin;
  const textMax = right - left - 90;
  const headerHeight = 40 + table.lines.length * 14 + 36;
  const perPage = Math.floor((PAGE.height - PAGE.margin * 2 - headerHeight - 30) / ROW);
  const pages: PdfRow[][] = [];
  for (let i = 0; i < table.rows.length; i += perPage) pages.push(table.rows.slice(i, i + perPage));
  if (pages.length === 0) pages.push([]);

  const text = (font: 'F1' | 'F2', size: number, x: number, y: number, value: string) =>
    `BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfString(value)} Tj ET`;
  const rightText = (font: 'F1' | 'F2', size: number, y: number, value: string) =>
    text(font, size, right - textWidth(value, size), y, value);
  const line = (y: number, gray: number) =>
    `${gray} G 0.6 w ${left} ${y.toFixed(2)} m ${right} ${y.toFixed(2)} l S`;

  const streams = pages.map((rows, index) => {
    const ops: string[] = [];
    let y = PAGE.height - PAGE.margin - 16;
    ops.push(text('F2', 16, left, y, table.heading));
    for (const l of table.lines) {
      y -= 16;
      ops.push(text('F1', 10, left, y, l));
    }
    y -= 30;
    ops.push(text('F2', SIZE, left, y, table.columns[0]));
    ops.push(rightText('F2', SIZE, y, table.columns[1]));
    ops.push(line(y - 6, 0.2));
    y -= 6;
    for (const r of rows) {
      y -= ROW;
      if (r.rule) ops.push(line(y + ROW - 4, 0.6));
      const font = r.bold ? 'F2' : 'F1';
      ops.push(text(font, SIZE, left, y, fit(r.text, textMax, SIZE)));
      ops.push(rightText(font, SIZE, y, r.amount));
    }
    const foot = footer(index + 1, pages.length);
    ops.push(text('F1', 9, (PAGE.width - textWidth(foot, 9)) / 2, PAGE.margin - 20, foot));
    return zlibSync(strToU8(ops.join('\n')));
  });

  // Oggetti: 1 catalogo, 2 pagine, 3–4 font, poi per ogni pagina la pagina e il suo contenuto.
  const objects: (string | { dict: string; data: Uint8Array })[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  streams.forEach((data, i) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
    );
    objects.push({ dict: `<< /Length ${data.length} /Filter /FlateDecode >>`, data });
  });

  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? strToU8(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  push('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'.replace(/[\u0080-\u00ff]/g, ' '));
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(length);
    if (typeof obj === 'string') push(`${i + 1} 0 obj\n${obj}\nendobj\n`);
    else {
      push(`${i + 1} 0 obj\n${obj.dict}\nstream\n`);
      push(obj.data);
      push('\nendstream\nendobj\n');
    }
  });
  const xref = length;
  push(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
      offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('') +
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
