/**
 * One-sheet `.xlsx` writer for the template and the rows with errors (RD-08). Internal: it is
 * not an export feature. Text is stored as inline strings, which a spreadsheet never evaluates,
 * so `=1+1` stays text without any prefix.
 */
import type { CellValue } from '../types';
import { cellText } from '../values';
import { writeZip } from './write-zip';

/** Index of each style in `cellXfs`. */
export const STYLE = { plain: 0, header: 1, text: 2, date: 3 } as const;

export type Style = (typeof STYLE)[keyof typeof STYLE];

export interface XlsxCell {
  value: CellValue;
  style?: Style;
}

export interface XlsxColumn {
  header: string;
  /** Format of the whole column, so that what is typed later keeps it. */
  style?: Style;
  /** Choices offered by the spreadsheet for every cell below the header. */
  list?: string[];
}

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Excel's limit for the text of a cell and for a list written inside a validation. */
const MAX_TEXT = 32_767;
const MAX_LIST = 255;
const LAST_ROW = 1_048_576;

/**
 * Characters XML cannot hold (and `\r`, which parsers normalise) are written as `_xHHHH_`, the
 * OOXML escape; an underscore that already looks like one is escaped itself.
 */
const UNSAFE =
  // eslint-disable-next-line no-control-regex
  /_(?=x[0-9a-fA-F]{4}_)|[\u0000-\u0008\u000b-\u001f\ufffe\uffff]|\p{Surrogate}/gu;

const escapeXml = (text: string) =>
  text
    .replace(UNSAFE, (char) => `_x${char.charCodeAt(0).toString(16).padStart(4, '0')}_`)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function columnName(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest ? columnName(rest - 1) : '') + String.fromCharCode(65 + (index % 26));
}

function cellXml({ value, style = STYLE.plain }: XlsxCell, reference: string): string {
  if (value === null || value === '') return '';
  const open = `<c r="${reference}"${style ? ` s="${style}"` : ''}`;
  if (typeof value === 'number' && Number.isFinite(value)) return `${open}><v>${value}</v></c>`;
  if (typeof value === 'boolean') return `${open} t="b"><v>${value ? 1 : 0}</v></c>`;
  const text = escapeXml(cellText(value).slice(0, MAX_TEXT));
  return `${open} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

const rowXml = (cells: XlsxCell[], row: number) =>
  `<row r="${row}">${cells.map((cell, i) => cellXml(cell, `${columnName(i)}${row}`)).join('')}</row>`;

function widthOf(column: XlsxColumn, index: number, rows: XlsxCell[][]): number {
  let longest = column.header.length;
  for (const row of rows) {
    longest = Math.max(longest, cellText(row[index]?.value ?? null).length);
  }
  return Math.min(50, Math.max(12, longest + 3));
}

function columnsXml(columns: XlsxColumn[], rows: XlsxCell[][]): string {
  const items = columns.map((column, i) => {
    const style = column.style ? ` style="${column.style}"` : '';
    const width = widthOf(column, i, rows);
    return `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"${style}/>`;
  });
  return `<cols>${items.join('')}</cols>`;
}

/** A list is left out when its choices cannot be written inside the validation itself. */
function validationsXml(columns: XlsxColumn[]): string {
  const items = columns.flatMap(({ list }, i) => {
    if (!list?.length || list.some((choice) => /[",]/.test(choice))) return [];
    const joined = list.join(',');
    if (joined.length > MAX_LIST) return [];
    const range = `${columnName(i)}2:${columnName(i)}${LAST_ROW}`;
    return [
      `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${range}">` +
        `<formula1>"${escapeXml(joined)}"</formula1></dataValidation>`,
    ];
  });
  if (!items.length) return '';
  return `<dataValidations count="${items.length}">${items.join('')}</dataValidations>`;
}

const DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

function sheetXml(columns: XlsxColumn[], rows: XlsxCell[][]): string {
  const header = columns.map(({ header: value }) => ({ value, style: STYLE.header }));
  const data = [header, ...rows].map((cells, i) => rowXml(cells, i + 1)).join('');
  return (
    `${DECLARATION}<worksheet xmlns="${MAIN}">` +
    '<sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
    `${columnsXml(columns, rows)}<sheetData>${data}</sheetData>` +
    `${validationsXml(columns)}</worksheet>`
  );
}

/** Format 49 is text (`@`) and 14 the short date of the reader's regional settings. */
const STYLES =
  `${DECLARATION}<styleSheet xmlns="${MAIN}">` +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
  '<fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

const relationships = (...targets: [type: string, target: string][]) =>
  `${DECLARATION}<Relationships xmlns="${PACKAGE}/relationships">` +
  targets
    .map(
      ([type, target], i) =>
        `<Relationship Id="rId${i + 1}" Type="${RELATIONS}/${type}" Target="${target}"/>`,
    )
    .join('') +
  '</Relationships>';

const override = (part: string, kind: string) =>
  `<Override PartName="/${part}" ContentType="${CONTENT}.${kind}+xml"/>`;

const CONTENT_TYPES =
  `${DECLARATION}<Types xmlns="${PACKAGE}/content-types">` +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  override('xl/workbook.xml', 'sheet.main') +
  override('xl/worksheets/sheet1.xml', 'worksheet') +
  override('xl/styles.xml', 'styles') +
  '</Types>';

const WORKBOOK =
  `${DECLARATION}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}">` +
  '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>';

export function writeXlsx(columns: XlsxColumn[], rows: XlsxCell[][]): Blob {
  return writeZip(
    [
      { name: '[Content_Types].xml', content: CONTENT_TYPES },
      { name: '_rels/.rels', content: relationships(['officeDocument', 'xl/workbook.xml']) },
      { name: 'xl/workbook.xml', content: WORKBOOK },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: relationships(['worksheet', 'worksheets/sheet1.xml'], ['styles', 'styles.xml']),
      },
      { name: 'xl/styles.xml', content: STYLES },
      { name: 'xl/worksheets/sheet1.xml', content: sheetXml(columns, rows) },
    ],
    XLSX_TYPE,
  );
}
