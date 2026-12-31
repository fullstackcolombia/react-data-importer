/** Builds ZIP and `.xlsx` packages in memory for the tests. */

export interface ZipOptions {
  store?: boolean;
  /** Writes sizes after the data, as streaming writers (Google Sheets, LibreOffice) do. */
  descriptors?: boolean;
  /** Replaces the declared uncompressed size. */
  declaredSize?: number;
  flags?: number;
}

const encoder = new TextEncoder();

async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function record(size: number, fields: [offset: number, bytes: 2 | 4, value: number][]) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  for (const [offset, width, value] of fields) {
    if (width === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
  }
  return bytes;
}

export async function makeZip(
  files: Record<string, string | Uint8Array<ArrayBuffer>>,
  options: ZipOptions = {},
): Promise<Blob> {
  const body: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  const method = options.store ? 0 : 8;
  const flags = (options.flags ?? 0) | (options.descriptors ? 8 : 0);

  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const packed = options.store ? data : await deflate(data);
    const nameBytes = encoder.encode(name);
    const known = !options.descriptors;
    const local = record(30, [
      [0, 4, 0x04034b50],
      [6, 2, flags],
      [8, 2, method],
      [18, 4, known ? packed.length : 0],
      [22, 4, known ? data.length : 0],
      [26, 2, nameBytes.length],
    ]);
    const trailer = options.descriptors
      ? record(16, [
          [0, 4, 0x08074b50],
          [8, 4, packed.length],
          [12, 4, data.length],
        ])
      : new Uint8Array();
    const entry = record(46, [
      [0, 4, 0x02014b50],
      [8, 2, flags],
      [10, 2, method],
      [20, 4, packed.length],
      [24, 4, options.declaredSize ?? data.length],
      [28, 2, nameBytes.length],
      [42, 4, offset],
    ]);
    body.push(local, nameBytes, packed, trailer);
    directory.push(entry, nameBytes);
    offset += local.length + nameBytes.length + packed.length + trailer.length;
  }

  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const count = directory.length / 2;
  const end = record(22, [
    [0, 4, 0x06054b50],
    [8, 2, count],
    [10, 2, count],
    [12, 4, size],
    [16, 4, offset],
  ]);
  return new Blob([...body, ...directory, end] as Uint8Array<ArrayBuffer>[]);
}

export interface SheetSpec {
  name: string;
  /** Content of `<sheetData>`. */
  data: string;
  state?: 'hidden' | 'veryHidden';
  chart?: boolean;
}

export interface XlsxSpec {
  sheets: SheetSpec[];
  /** Content of `<sst>`. */
  shared?: string;
  /** `[numFmtId, formatCode?]` for each cell style, in `s` order. */
  formats?: [id: number, code?: string][];
  date1904?: boolean;
  /** Namespace prefix on every spreadsheet element, e.g. `x`. */
  prefix?: string;
  /** Writes relationship targets as absolute paths, as openpyxl does. */
  absolute?: boolean;
}

const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function prefixed(xml: string, prefix?: string): string {
  return prefix ? xml.replace(/<(\/?)(?![?!])/g, `<$1${prefix}:`) : xml;
}

const relationships = (items: [id: string, kind: string, target: string][]) =>
  `${HEADER}<Relationships xmlns="${REL}">${items
    .map(
      ([id, kind, target]) => `<Relationship Id="${id}" Type="${REL}/${kind}" Target="${target}"/>`,
    )
    .join('')}</Relationships>`;

export function xlsxFiles(spec: XlsxSpec): Record<string, string> {
  const target = (path: string) => (spec.absolute ? `/xl/${path}` : path);
  const part = (xml: string) => HEADER + prefixed(xml, spec.prefix);
  const files: Record<string, string> = {
    '_rels/.rels': relationships([['rId1', 'officeDocument', 'xl/workbook.xml']]),
  };
  const relations: [string, string, string][] = [];
  const sheets = spec.sheets.map((sheet, index) => {
    const kind = sheet.chart ? 'chartsheet' : 'worksheet';
    const path = `${kind}s/sheet${index + 1}.xml`;
    files[`xl/${path}`] = part(`<${kind}><sheetData>${sheet.data}</sheetData></${kind}>`);
    relations.push([`rId${index + 1}`, kind, target(path)]);
    const state = sheet.state ? ` state="${sheet.state}"` : '';
    return `<sheet name="${escape(sheet.name)}" sheetId="${index + 1}"${state} r:id="rId${index + 1}"/>`;
  });
  files['xl/workbook.xml'] = part(
    `<workbook><workbookPr${spec.date1904 ? ' date1904="1"' : ''}/><sheets>${sheets.join('')}</sheets></workbook>`,
  ).replace(/(<\/?)(\w+:)?id=/g, '$1id=');
  if (spec.shared !== undefined) {
    files['xl/sharedStrings.xml'] = part(`<sst>${spec.shared}</sst>`);
    relations.push(['rId90', 'sharedStrings', target('sharedStrings.xml')]);
  }
  if (spec.formats) {
    const codes = spec.formats
      .filter(([, code]) => code !== undefined)
      .map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${escape(code as string)}"/>`);
    const xfs = spec.formats.map(([id]) => `<xf numFmtId="${id}"/>`);
    files['xl/styles.xml'] = part(
      `<styleSheet><numFmts>${codes.join('')}</numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs>${xfs.join('')}</cellXfs></styleSheet>`,
    );
    relations.push(['rId91', 'styles', target('styles.xml')]);
  }
  files['xl/_rels/workbook.xml.rels'] = relationships(relations);
  return files;
}

export const makeXlsx = async (spec: XlsxSpec, options?: ZipOptions) =>
  makeZip(xlsxFiles(spec), options);

/** A workbook with a single sheet. */
export const sheetXlsx = (data: string, extra: Partial<XlsxSpec> = {}) =>
  makeXlsx({ sheets: [{ name: 'Sheet1', data }], ...extra });
