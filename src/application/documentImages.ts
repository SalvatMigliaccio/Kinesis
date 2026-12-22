/**
 * Pagine e foto in preparazione, prima di essere salvate (RF-DOC-01, RF-DOC-02): riconoscimento del
 * file, ridimensionamento, rotazione, ritaglio e miniatura. Tutto resta in memoria.
 * Usa moduli nativi non presenti nelle vecchie build: importarlo solo dalle schermate della cartella.
 */
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';

import {
  cropToPixels,
  MAX_FILE_BYTES,
  MAX_IMAGE_SIDE,
  sniffFile,
  stripJpegMetadata,
} from '../domain/documents';
import { discardUri, pickFiles, readUri, type PickedFile } from '../infra/documents/media';
import type { NewFile } from './documents';
import { session } from './session';

const THUMB_SIDE = 360;

export interface DraftPage extends NewFile {
  key: string;
  /** Nome del file di origine, `null` per le foto scattate. */
  name: string | null;
  /** Immagine intera come data URI, per anteprima e ritaglio; `null` per i PDF. */
  uri: string | null;
  thumbUri: string | null;
  width: number;
  height: number;
}

export type FileProblem = 'too_large' | 'unsupported' | 'unreadable';

let counter = 0;
const nextKey = () => `p${++counter}`;
const dataUri = (base64: string) => `data:image/jpeg;base64,${base64}`;

/** Ricodifica in JPEG senza metadati; il file temporaneo si cancella subito. */
async function save(
  image: ImageRef,
  compress: number,
): Promise<{ bytes: Uint8Array; uri: string }> {
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
  try {
    return {
      bytes: stripJpegMetadata(await readUri(result.uri)),
      uri: dataUri(result.base64 ?? ''),
    };
  } finally {
    discardUri(result.uri);
  }
}

async function shrink(image: ImageRef, side: number): Promise<ImageRef> {
  if (Math.max(image.width, image.height) <= side) return image;
  return ImageManipulator.manipulate(image, { maxWidth: side, maxHeight: side }).renderAsync();
}

async function toPage(image: ImageRef, name: string | null): Promise<DraftPage> {
  const full = await shrink(image, MAX_IMAGE_SIDE);
  const small = await shrink(full, THUMB_SIDE);
  const content = await save(full, 0.8);
  const thumb = await save(small, 0.7);
  const page: DraftPage = {
    key: nextKey(),
    name,
    mimeType: 'image/jpeg',
    bytes: content.bytes,
    thumb: thumb.bytes,
    uri: content.uri,
    thumbUri: thumb.uri,
    width: full.width,
    height: full.height,
  };
  for (const ref of new Set([image, full, small])) ref.release();
  return page;
}

export async function pageFromImage(uri: string, name: string | null): Promise<DraftPage> {
  // Decodifica già ridotta: una foto da 50 megapixel intera riempirebbe la memoria del tablet.
  const image = await ImageManipulator.manipulate(uri, {
    maxWidth: MAX_IMAGE_SIDE,
    maxHeight: MAX_IMAGE_SIDE,
  }).renderAsync();
  return toPage(image, name);
}

/** Foto appena scattata: il file della fotocamera si cancella anche se qualcosa va storto. */
export async function pageFromCamera(uri: string): Promise<DraftPage> {
  try {
    return await pageFromImage(uri, null);
  } finally {
    discardUri(uri);
  }
}

export type PageEdit =
  | { kind: 'rotate'; degrees: 90 | -90 }
  | { kind: 'crop'; box: { left: number; top: number; right: number; bottom: number } };

export async function editPage(page: DraftPage, edit: PageEdit): Promise<DraftPage> {
  if (!page.uri) return page;
  const context = ImageManipulator.manipulate(page.uri);
  if (edit.kind === 'rotate') context.rotate(edit.degrees);
  else context.crop(cropToPixels(edit.box, page.width, page.height));
  return { ...(await toPage(await context.renderAsync(), page.name)), key: page.key };
}

async function pageFromFile(file: PickedFile): Promise<DraftPage | FileProblem> {
  if (file.size > MAX_FILE_BYTES) return 'too_large';
  try {
    const bytes = await readUri(file.uri);
    if (bytes.length > MAX_FILE_BYTES) return 'too_large';
    const type = sniffFile(bytes);
    if (type === 'pdf')
      return {
        key: nextKey(),
        name: file.name,
        mimeType: 'application/pdf',
        bytes,
        thumb: null,
        uri: null,
        thumbUri: null,
        width: 0,
        height: 0,
      };
    return type === 'image' ? await pageFromImage(file.uri, file.name) : 'unsupported';
  } catch {
    return 'unreadable';
  }
}

export interface PickedPages {
  pages: DraftPage[];
  problems: { name: string; problem: FileProblem }[];
}

/** "Carica PDF o immagine" (RF-DOC-01): anche più file insieme. */
export async function pickPages(): Promise<PickedPages> {
  const files = await session.duringExternalActivity(pickFiles);
  const out: PickedPages = { pages: [], problems: [] };
  for (const file of files) {
    const r = await pageFromFile(file);
    discardUri(file.uri);
    if (typeof r === 'string') out.problems.push({ name: file.name, problem: r });
    else out.pages.push(r);
  }
  return out;
}
