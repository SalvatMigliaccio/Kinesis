import {
  cropToPixels,
  daysLeftInTrash,
  formatFileSize,
  photoTitle,
  sniffFile,
  stripJpegMetadata,
  titleFromFileName,
} from './documents';

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const segment = (marker: number, body: number[]) => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];

describe('documenti', () => {
  it('propone il titolo dal nome del file o dalla data', () => {
    expect(titleFromFileName('RMN_spalla__dx.2026.pdf')).toBe('RMN spalla dx.2026');
    expect(titleFromFileName('referto')).toBe('referto');
    expect(photoTitle('2027-01-08')).toBe('Foto del 08/01/2027');
  });

  it('riconosce il tipo dal contenuto', () => {
    expect(sniffFile(new Uint8Array(ascii('%PDF-1.7')))).toBe('pdf');
    expect(sniffFile(new Uint8Array([0xef, 0xbb, 0xbf, ...ascii('%PDF-1.4')]))).toBe('pdf');
    expect(sniffFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image');
    expect(sniffFile(new Uint8Array([0, 0, 0, 24, ...ascii('ftypheic')]))).toBe('image');
    expect(sniffFile(new Uint8Array(ascii('PK documento')))).toBeNull();
    expect(sniffFile(new Uint8Array())).toBeNull();
  });

  it('toglie EXIF, XMP e commenti da un JPEG lasciando immagine e colori', () => {
    const jfif = segment(0xe0, ascii('JFIF'));
    const icc = segment(0xe2, ascii('ICC_PROFILE'));
    const table = segment(0xdb, [1, 2, 3]);
    // Dopo SOS i byte dell'immagine possono contenere qualunque cosa, anche 0xffe1.
    const scan = [...segment(0xda, [0]), 9, 9, 0xff, 0x00, 0xff, 0xe1, 7, 0xff, 0xd9];
    const dirty = new Uint8Array([
      0xff,
      0xd8,
      ...jfif,
      ...segment(0xe1, ascii('Exif GPSLatitude 41.9')),
      ...icc,
      ...segment(0xed, ascii('Photoshop')),
      ...segment(0xfe, ascii('commento')),
      ...table,
      ...scan,
    ]);
    const clean = new Uint8Array([0xff, 0xd8, ...jfif, ...icc, ...table, ...scan]);
    expect(stripJpegMetadata(dirty)).toEqual(clean);
    expect(stripJpegMetadata(clean)).toBe(clean);
    const png = new Uint8Array([0x89, ...ascii('PNG')]);
    expect(stripJpegMetadata(png)).toBe(png);
  });

  it('giorni rimasti nel cestino e dimensioni leggibili', () => {
    const now = new Date('2027-01-31T12:00:00Z');
    expect(daysLeftInTrash('2027-01-31T11:00:00Z', now)).toBe(30);
    expect(daysLeftInTrash('2027-01-01T13:00:00Z', now)).toBe(1);
    expect(daysLeftInTrash('2026-01-01T13:00:00Z', now)).toBe(0);
    expect([formatFileSize(300), formatFileSize(184_320), formatFileSize(2_516_582)]).toEqual([
      '1 KB',
      '180 KB',
      '2,4 MB',
    ]);
  });

  it('il ritaglio resta dentro l’immagine', () => {
    expect(cropToPixels({ left: 0.1, top: 0.25, right: 0.6, bottom: 1 }, 1000, 800)).toEqual({
      originX: 100,
      originY: 200,
      width: 500,
      height: 600,
    });
    expect(cropToPixels({ left: -1, top: 0, right: 3, bottom: 0 }, 10, 10)).toEqual({
      originX: 0,
      originY: 0,
      width: 10,
      height: 1,
    });
  });
});
