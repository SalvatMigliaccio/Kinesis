/** Regole della cartella clinica (RF-DOC-01…06): tipi, titoli proposti, limiti, metadati. */
import { formatItalianDate, type LocalDate } from './time';

export const DOCUMENT_KIND_VALUES = ['report', 'image', 'prescription', 'consent'] as const;
export type DocumentKind = (typeof DOCUMENT_KIND_VALUES)[number];
export type DocumentMime = 'application/pdf' | 'image/jpeg' | 'image/png';

/** Dimensione massima di un file (A-41). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_TITLE = 120;
export const MAX_NOTES = 500;
/** Giorni nel cestino prima della cancellazione definitiva (RF-DOC-06, A-44). */
export const TRASH_DAYS = 30;
/** Lato lungo massimo delle immagini salvate (RF-DOC-02 CA4). */
export const MAX_IMAGE_SIDE = 2500;

export interface DocumentInput {
  kind: DocumentKind | null;
  title: string;
  documentOn: LocalDate;
  planId?: string | null;
  notes?: string | null;
}

export type DocumentError =
  'kind_required' | 'title_required' | 'title_too_long' | 'date_invalid' | 'notes_too_long';

export function validateDocument(input: DocumentInput): DocumentError[] {
  const errors: DocumentError[] = [];
  if (!input.kind) errors.push('kind_required');
  const title = input.title.trim();
  if (!title) errors.push('title_required');
  if (title.length > MAX_TITLE) errors.push('title_too_long');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.documentOn) ||
    Number.isNaN(Date.parse(`${input.documentOn}T00:00:00Z`))
  )
    errors.push('date_invalid');
  if ((input.notes?.trim().length ?? 0) > MAX_NOTES) errors.push('notes_too_long');
  return errors;
}

/** Titolo proposto dal nome del file: senza estensione, con spazi al posto di `_`. */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, MAX_TITLE);
}

export function photoTitle(date: LocalDate): string {
  return `Foto del ${formatItalianDate(date)}`;
}

/** Tipo riconosciuto dal contenuto, non dal nome: un file rinominato non inganna. */
export function sniffFile(bytes: Uint8Array): 'pdf' | 'image' | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  // La firma di un PDF può essere preceduta da qualche byte.
  if (ascii(0, Math.min(1024, bytes.length)).includes('%PDF-')) return 'pdf';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image';
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image';
  if (ascii(4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1|avif)/.test(ascii(8, 12))) return 'image';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image';
  return null;
}

/**
 * Toglie da un JPEG i metadati (EXIF con posizione GPS, XMP, IPTC, commenti), RNF-PRI-07. La
 * ricodifica dell'immagine li elimina già: questa è la garanzia che non ne resti nessuno. Restano
 * JFIF (APP0), profilo colore (APP2) e Adobe (APP14), che servono a mostrare i colori giusti.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let at = 2;
  let removed = false;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1]!;
    // Da qui in poi ci sono i dati dell'immagine: si copiano così come sono.
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const end = at + 2 + ((bytes[at + 2]! << 8) | bytes[at + 3]!);
    if (end > bytes.length) break;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keep = (isApp && [0xe0, 0xe2, 0xee].includes(marker)) || (!isApp && marker !== 0xfe);
    if (keep) kept.push(bytes.subarray(at, end));
    else removed = true;
    at = end;
  }
  if (!removed) return bytes;
  kept.push(bytes.subarray(at));
  const out = new Uint8Array(kept.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of kept) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** Istante prima del quale un documento nel cestino si cancella definitivamente. */
export function trashLimit(now: Date): string {
  return new Date(now.getTime() - TRASH_DAYS * 86_400_000).toISOString();
}

export function daysLeftInTrash(deletedAt: string, now: Date): number {
  const left = Date.parse(deletedAt) + TRASH_DAYS * 86_400_000 - now.getTime();
  return Math.max(0, Math.ceil(left / 86_400_000));
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export interface CropRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** Ritaglio in pixel da un riquadro in frazioni (0–1) dell'immagine, sempre dentro i bordi. */
export function cropToPixels(
  box: { left: number; top: number; right: number; bottom: number },
  width: number,
  height: number,
): CropRect {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const originX = Math.floor(clamp(box.left) * width);
  const originY = Math.floor(clamp(box.top) * height);
  return {
    originX,
    originY,
    width: Math.max(1, Math.min(width - originX, Math.round(clamp(box.right) * width) - originX)),
    height: Math.max(
      1,
      Math.min(height - originY, Math.round(clamp(box.bottom) * height) - originY),
    ),
  };
}
