/**
 * Cartella di lavoro Excel `.xlsx` (Office Open XML) scritta a mano, senza librerie pesanti: più
 * fogli, celle di testo, importi in euro, date e ore vere (ordinabili e filtrabili), formule con il
 * valore già calcolato, stili, filtri, righe raggruppabili e grafici nativi (barre, colonne, torta)
 * che leggono i dati dalle celle.
 */
import { strToU8, zipSync } from 'fflate';

export type CellKind = 'text' | 'money' | 'date' | 'time' | 'int' | 'percent';
export type CellStyle =
  | 'normal'
  | 'title'
  | 'subtitle'
  | 'section'
  | 'header'
  | 'bold'
  | 'group'
  | 'subtotal'
  | 'total'
  | 'kpiLabel'
  | 'kpiValue'
  | 'muted';

export interface Cell {
  kind: CellKind;
  /**
   * `text`: testo; `money`: centesimi; `date`: `AAAA-MM-GG`; `time`: `HH:MM`; `int`: intero;
   * `percent`: frazione 0–1.
   */
  value: string | number;
  style?: CellStyle;
  /** Formula senza `=`; `value` è il risultato già calcolato. */
  formula?: string;
}

export interface SheetRow {
  cells: (Cell | null)[];
  /** Livello di raggruppamento (1 = righe richiudibili sotto il totale). */
  outline?: 1;
  height?: number;
}

export interface ChartSpec {
  type: 'bar' | 'column' | 'pie';
  title: string;
  seriesName: string;
  /** Intervalli A1 sul foglio stesso, es. `A9:A12`. */
  categoriesRef: string;
  valuesRef: string;
  categories: string[];
  /** Valori come nelle celle (euro, non centesimi). */
  values: number[];
  /** Posizione in celle (indice da 0): colonna e riga di inizio e di fine. */
  from: [number, number];
  to: [number, number];
}

export interface SheetSpec {
  name: string;
  /** Larghezze delle colonne in caratteri. */
  widths: number[];
  rows: SheetRow[];
  /** Righe bloccate in alto durante lo scorrimento. */
  freezeRows?: number;
  autoFilter?: string;
  merges?: string[];
  charts?: ChartSpec[];
  /** Orizzontale per la stampa. */
  landscape?: boolean;
  /** In stampa tutto su una pagina (altrimenti solo adattato in larghezza). */
  onePage?: boolean;
}

const COLORS = {
  primary: '0B57D0',
  headerText: 'FFFFFF',
  groupFill: 'D3E3FD',
  totalFill: 'EEF2F7',
  muted: '5F6368',
  line: 'C4C7C5',
  chart: ['0B57D0', '1E8E3E', 'F9AB00', 'D93025', '8430CE', '12B5CB', 'E8710A', '5F6368'],
};

const xml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    // Caratteri di controllo non ammessi in XML.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** Il nome del foglio: massimo 31 caratteri, senza `[]:*?/\`. */
export const safeSheetName = (name: string) => name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31);

/** Lettere della colonna da indice 0: 0 → A, 26 → AA. */
export function columnLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Riferimento assoluto per i grafici: `'Riepilogo'!$A$9:$A$12`. */
function absoluteRef(sheet: string, ref: string): string {
  const abs = ref.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2');
  return `'${sheet.replaceAll("'", "''")}'!${abs}`;
}

/** Giorni dal 30/12/1899, come conta Excel. */
function dateSerial(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000 + 25_569;
}

function timeSerial(time: string): number {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return (h * 60 + m) / 1440;
}

// --- Stili -----------------------------------------------------------------------------------

const NUM_FMT: Record<CellKind, number> = {
  text: 0,
  int: 1,
  money: 164,
  date: 165,
  time: 166,
  percent: 167,
};
const NUM_FMTS =
  '<numFmts count="4">' +
  '<numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;;[Red]\\-#,##0.00\\ &quot;€&quot;"/>' +
  '<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/>' +
  '<numFmt numFmtId="166" formatCode="hh:mm"/>' +
  '<numFmt numFmtId="167" formatCode="0.0%"/>' +
  '</numFmts>';

// Font: 0 normale, 1 grassetto, 2 titolo, 3 sottotitolo grigio, 4 intestazione bianca,
// 5 sezione blu, 6 valore grande.
const FONTS = [
  '<font><sz val="11"/><name val="Calibri"/></font>',
  '<font><b/><sz val="11"/><name val="Calibri"/></font>',
  `<font><b/><sz val="18"/><color rgb="FF${COLORS.primary}"/><name val="Calibri"/></font>`,
  `<font><sz val="10"/><color rgb="FF${COLORS.muted}"/><name val="Calibri"/></font>`,
  `<font><b/><sz val="11"/><color rgb="FF${COLORS.headerText}"/><name val="Calibri"/></font>`,
  `<font><b/><sz val="13"/><color rgb="FF${COLORS.primary}"/><name val="Calibri"/></font>`,
  '<font><b/><sz val="16"/><name val="Calibri"/></font>',
];
// Riempimenti: 0 e 1 obbligatori, 2 intestazione, 3 gruppo, 4 totale.
const FILLS = [
  '<fill><patternFill patternType="none"/></fill>',
  '<fill><patternFill patternType="gray125"/></fill>',
  ...[COLORS.primary, COLORS.groupFill, COLORS.totalFill].map(
    (c) =>
      `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`,
  ),
];
// Bordi: 0 nessuno, 1 linea sopra, 2 linea sotto, 3 linea sopra doppia.
const BORDERS = [
  '<border><left/><right/><top/><bottom/><diagonal/></border>',
  `<border><left/><right/><top style="thin"><color rgb="FF${COLORS.line}"/></top><bottom/><diagonal/></border>`,
  `<border><left/><right/><top/><bottom style="thin"><color rgb="FF${COLORS.line}"/></bottom><diagonal/></border>`,
  '<border><left/><right/><top style="double"><color rgb="FF000000"/></top><bottom/><diagonal/></border>',
];
const STYLE_PARTS: Record<CellStyle, { font: number; fill: number; border: number }> = {
  normal: { font: 0, fill: 0, border: 0 },
  title: { font: 2, fill: 0, border: 0 },
  subtitle: { font: 3, fill: 0, border: 0 },
  section: { font: 5, fill: 0, border: 2 },
  header: { font: 4, fill: 2, border: 0 },
  bold: { font: 1, fill: 0, border: 0 },
  group: { font: 1, fill: 3, border: 0 },
  subtotal: { font: 1, fill: 0, border: 1 },
  total: { font: 1, fill: 4, border: 3 },
  kpiLabel: { font: 3, fill: 0, border: 0 },
  kpiValue: { font: 6, fill: 0, border: 0 },
  muted: { font: 3, fill: 0, border: 0 },
};

class Styles {
  private readonly xfs: string[] = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  ];
  private readonly index = new Map<string, number>([['text|normal', 0]]);

  id(kind: CellKind, style: CellStyle): number {
    const key = `${kind}|${style}`;
    const found = this.index.get(key);
    if (found !== undefined) return found;
    const p = STYLE_PARTS[style];
    const fmt = NUM_FMT[kind];
    const align =
      style === 'header'
        ? '<alignment vertical="center" wrapText="1"/>'
        : style === 'kpiLabel' || style === 'kpiValue'
          ? '<alignment horizontal="left"/>'
          : kind === 'date' || kind === 'time'
            ? '<alignment horizontal="center"/>'
            : '';
    const xf =
      `<xf numFmtId="${fmt}" fontId="${p.font}" fillId="${p.fill}" borderId="${p.border}" xfId="0"` +
      `${fmt ? ' applyNumberFormat="1"' : ''}${p.font ? ' applyFont="1"' : ''}` +
      `${p.fill ? ' applyFill="1"' : ''}${p.border ? ' applyBorder="1"' : ''}` +
      (align ? ` applyAlignment="1">${align}</xf>` : '/>');
    this.xfs.push(xf);
    this.index.set(key, this.xfs.length - 1);
    return this.xfs.length - 1;
  }

  toXml(): string {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      NUM_FMTS +
      `<fonts count="${FONTS.length}">${FONTS.join('')}</fonts>` +
      `<fills count="${FILLS.length}">${FILLS.join('')}</fills>` +
      `<borders count="${BORDERS.length}">${BORDERS.join('')}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}

// --- Fogli -----------------------------------------------------------------------------------

function cellXml(ref: string, cell: Cell, styles: Styles): string {
  const s = styles.id(cell.kind, cell.style ?? 'normal');
  // Cella vuota con solo lo stile: il testo della cella a sinistra può continuare sopra.
  if (cell.kind === 'text' && cell.value === '') return `<c r="${ref}" s="${s}"/>`;
  if (cell.kind === 'text')
    return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${xml(String(cell.value))}</t></is></c>`;
  const v =
    cell.kind === 'money'
      ? (Number(cell.value) / 100).toFixed(2)
      : cell.kind === 'date'
        ? String(dateSerial(String(cell.value)))
        : cell.kind === 'time'
          ? String(timeSerial(String(cell.value)))
          : String(cell.value);
  const f = cell.formula ? `<f>${xml(cell.formula)}</f>` : '';
  return `<c r="${ref}" s="${s}">${f}<v>${v}</v></c>`;
}

function sheetXml(sheet: SheetSpec, styles: Styles, hasDrawing: boolean): string {
  const rows = sheet.rows.map((row, i) => {
    const r = i + 1;
    const cells = row.cells
      .map((c, j) => (c ? cellXml(`${columnLetter(j)}${r}`, c, styles) : ''))
      .join('');
    const attrs =
      (row.outline ? ` outlineLevel="${row.outline}"` : '') +
      (row.height ? ` ht="${row.height}" customHeight="1"` : '');
    return `<row r="${r}"${attrs}>${cells}</row>`;
  });
  const grouped = sheet.rows.some((r) => r.outline);
  const pane = sheet.freezeRows
    ? `<pane ySplit="${sheet.freezeRows}" topLeftCell="A${sheet.freezeRows + 1}" activePane="bottomLeft" state="frozen"/>`
    : '';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheetPr>${grouped ? '<outlinePr summaryBelow="1"/>' : ''}<pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView workbookViewId="0" showGridLines="${sheet.charts?.length ? 0 : 1}">${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"${grouped ? ' outlineLevelRow="1"' : ''}/>` +
    `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${rows.join('')}</sheetData>` +
    (sheet.autoFilter ? `<autoFilter ref="${sheet.autoFilter}"/>` : '') +
    (sheet.merges?.length
      ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '') +
    '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${sheet.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="${sheet.onePage ? 1 : 0}"/>` +
    (hasDrawing ? '<drawing r:id="rId1"/>' : '') +
    '</worksheet>'
  );
}

// --- Grafici ---------------------------------------------------------------------------------

const EURO_FMT = '#,##0\\ &quot;€&quot;';
const noLine = '<a:ln><a:noFill/></a:ln>';

function richTitle(text: string): string {
  return (
    '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr>' +
    `<a:r><a:rPr lang="it-IT" sz="1200" b="1"/><a:t>${xml(text)}</a:t></a:r></a:p></c:rich></c:tx>` +
    '<c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>'
  );
}

function seriesData(sheet: string, chart: ChartSpec): string {
  const cats = chart.categories
    .map((c, i) => `<c:pt idx="${i}"><c:v>${xml(c)}</c:v></c:pt>`)
    .join('');
  const vals = chart.values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('');
  return (
    `<c:cat><c:strRef><c:f>${xml(absoluteRef(sheet, chart.categoriesRef))}</c:f>` +
    `<c:strCache><c:ptCount val="${chart.categories.length}"/>${cats}</c:strCache></c:strRef></c:cat>` +
    `<c:val><c:numRef><c:f>${xml(absoluteRef(sheet, chart.valuesRef))}</c:f>` +
    `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${chart.values.length}"/>${vals}</c:numCache></c:numRef></c:val>`
  );
}

function labels(opts: { value: boolean; percent: boolean; position?: string }): string {
  return (
    '<c:dLbls>' +
    (opts.value ? `<c:numFmt formatCode="${EURO_FMT}" sourceLinked="0"/>` : '') +
    `<c:spPr><a:noFill/>${noLine}</c:spPr>` +
    '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="it-IT"/></a:p></c:txPr>' +
    (opts.position ? `<c:dLblPos val="${opts.position}"/>` : '') +
    `<c:showLegendKey val="0"/><c:showVal val="${opts.value ? 1 : 0}"/><c:showCatName val="0"/>` +
    `<c:showSerName val="0"/><c:showPercent val="${opts.percent ? 1 : 0}"/><c:showBubbleSize val="0"/>` +
    '</c:dLbls>'
  );
}

function chartXml(sheet: string, chart: ChartSpec): string {
  const head =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:lang val="it-IT"/><c:roundedCorners val="0"/><c:chart>' +
    richTitle(chart.title);
  const tail =
    '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
    `<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="${COLORS.line}"/></a:solidFill></a:ln></c:spPr>` +
    '</c:chartSpace>';
  const tx = `<c:tx><c:v>${xml(chart.seriesName)}</c:v></c:tx>`;

  if (chart.type === 'pie') {
    const points = chart.values
      .map(
        (_, i) =>
          `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="${COLORS.chart[i % COLORS.chart.length]}"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>`,
      )
      .join('');
    return (
      head +
      '<c:plotArea><c:layout/><c:pieChart><c:varyColors val="1"/>' +
      `<c:ser><c:idx val="0"/><c:order val="0"/>${tx}${points}` +
      labels({ value: false, percent: true, position: 'bestFit' }) +
      seriesData(sheet, chart) +
      '</c:ser><c:firstSliceAng val="0"/></c:pieChart></c:plotArea>' +
      '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>' +
      tail
    );
  }

  const horizontal = chart.type === 'bar';
  return (
    head +
    '<c:plotArea><c:layout/><c:barChart>' +
    `<c:barDir val="${horizontal ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>` +
    `<c:ser><c:idx val="0"/><c:order val="0"/>${tx}` +
    `<c:spPr><a:solidFill><a:srgbClr val="${COLORS.primary}"/></a:solidFill></c:spPr>` +
    '<c:invertIfNegative val="0"/>' +
    labels({ value: true, percent: false, position: 'outEnd' }) +
    seriesData(sheet, chart) +
    '</c:ser><c:gapWidth val="60"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>' +
    // Barre orizzontali: il primo paziente (il totale più alto) in cima.
    `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling>` +
    `<c:delete val="0"/><c:axPos val="${horizontal ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/>` +
    '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' +
    `<c:spPr>${noLine}</c:spPr>` +
    '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="it-IT"/></a:p></c:txPr>' +
    '<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
    '<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling>' +
    // Con le barre orizzontali gli importi sono già sulle barre: l'asse dei valori si nasconde.
    `<c:delete val="${horizontal ? 1 : 0}"/><c:axPos val="${horizontal ? 'b' : 'l'}"/>` +
    `<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E8EAED"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>` +
    `<c:numFmt formatCode="${EURO_FMT}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/>` +
    `<c:tickLblPos val="nextTo"/><c:spPr>${noLine}</c:spPr>` +
    '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="it-IT"/></a:p></c:txPr>' +
    '<c:crossAx val="5001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>' +
    '</c:plotArea>' +
    tail
  );
}

function drawingXml(charts: ChartSpec[], firstRel: number): string {
  const anchors = charts.map(
    (c, i) =>
      '<xdr:twoCellAnchor editAs="oneCell">' +
      `<xdr:from><xdr:col>${c.from[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${c.from[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
      `<xdr:to><xdr:col>${c.to[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${c.to[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
      `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Grafico ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
      '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
      `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${firstRel + i}"/>` +
      '</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>',
  );
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    anchors.join('') +
    '</xdr:wsDr>'
  );
}

const rels = (items: { id: string; type: string; target: string }[]) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  items
    .map(
      (r) =>
        `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${r.type}" Target="${r.target}"/>`,
    )
    .join('') +
  '</Relationships>';

export function buildWorkbook(sheets: readonly SheetSpec[]): Uint8Array {
  const styles = new Styles();
  const files: Record<string, string> = {};
  const overrides: string[] = [];
  let chartNo = 0;
  let drawingNo = 0;

  sheets.forEach((sheet, i) => {
    const n = i + 1;
    const name = safeSheetName(sheet.name);
    const charts = sheet.charts ?? [];
    files[`xl/worksheets/sheet${n}.xml`] = sheetXml(sheet, styles, charts.length > 0);
    overrides.push(
      `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    if (charts.length === 0) return;
    drawingNo += 1;
    files[`xl/worksheets/_rels/sheet${n}.xml.rels`] = rels([
      { id: 'rId1', type: 'drawing', target: `../drawings/drawing${drawingNo}.xml` },
    ]);
    files[`xl/drawings/drawing${drawingNo}.xml`] = drawingXml(charts, 1);
    overrides.push(
      `<Override PartName="/xl/drawings/drawing${drawingNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
    );
    const chartRels = charts.map((c, k) => {
      chartNo += 1;
      files[`xl/charts/chart${chartNo}.xml`] = chartXml(name, c);
      overrides.push(
        `<Override PartName="/xl/charts/chart${chartNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
      );
      return { id: `rId${k + 1}`, type: 'chart', target: `../charts/chart${chartNo}.xml` };
    });
    files[`xl/drawings/_rels/drawing${drawingNo}.xml.rels`] = rels(chartRels);
  });

  files['[Content_Types].xml'] =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    overrides.join('') +
    '</Types>';
  files['_rels/.rels'] = rels([{ id: 'rId1', type: 'officeDocument', target: 'xl/workbook.xml' }]);
  const filterNames = sheets
    .map((s, i) =>
      s.autoFilter
        ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(absoluteRef(safeSheetName(s.name), s.autoFilter))}</definedName>`
        : '',
    )
    .join('');
  files['xl/workbook.xml'] =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<bookViews><workbookView activeTab="0"/></bookViews><sheets>' +
    sheets
      .map(
        (s, i) =>
          `<sheet name="${xml(safeSheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join('') +
    '</sheets>' +
    (filterNames ? `<definedNames>${filterNames}</definedNames>` : '') +
    '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
  files['xl/_rels/workbook.xml.rels'] = rels([
    ...sheets.map((_, i) => ({
      id: `rId${i + 1}`,
      type: 'worksheet',
      target: `worksheets/sheet${i + 1}.xml`,
    })),
    { id: `rId${sheets.length + 1}`, type: 'styles', target: 'styles.xml' },
  ]);
  // Gli stili si conoscono solo dopo aver scritto le celle.
  files['xl/styles.xml'] = styles.toXml();

  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), {
    level: 6,
  });
}
