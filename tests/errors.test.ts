import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseFile, type ParseOptions } from '../src';
import { MAX_INFLATED_BYTES, openZip } from '../src/core/xlsx/zip';
import { makeZip, sheetXlsx, xlsxFiles } from './zip-helper';

const code = async (file: Blob, options?: ParseOptions) =>
  parseFile(file, options).then(
    () => 'ok',
    (error: { name: string; code?: string }) => error.code ?? error.name,
  );

const one = '<row><c><v>1</v></c></row>';

/** A compound file header followed by one directory entry. */
function compound(entry: string) {
  const bytes = new Uint8Array(1024);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  Array.from(entry).forEach((char, i) => (bytes[512 + i * 2] = char.charCodeAt(0)));
  return new Blob([bytes]);
}

afterEach(() => vi.unstubAllGlobals());

describe('rejected files', () => {
  it('inflates at most 200 MB of a package', () => {
    expect(MAX_INFLATED_BYTES).toBe(200 * 1024 * 1024);
  });

  it('tells an encrypted workbook from a legacy .xls', async () => {
    expect(await code(compound('EncryptedPackage'))).toBe('ENCRYPTED_FILE');
    expect(await code(compound('Workbook'))).toBe('UNSUPPORTED_FILE');
    expect(await code(await makeZip({ a: 'a' }, { flags: 1 }))).not.toBe('ok');
  });

  it('rejects other packages and binary files', async () => {
    const ods = await makeZip({ mimetype: 'application/vnd.oasis', 'content.xml': '<a/>' });
    const docx = await makeZip({
      '_rels/.rels':
        '<Relationships><Relationship Id="r" Type="x/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml': '<document/>',
    });
    expect(await code(ods)).toBe('UNSUPPORTED_FILE');
    expect(await code(docx)).toBe('UNSUPPORTED_FILE');
    expect(await code(new Blob(['%PDF-1.7\n1 0 obj']))).toBe('UNSUPPORTED_FILE');
    expect(await code(new Blob([new Uint8Array([1, 2, 0, 3])]))).toBe('UNSUPPORTED_FILE');
  });

  it('rejects empty files', async () => {
    expect(await code(new Blob([]))).toBe('EMPTY_FILE');
    expect(await code(new Blob(['\ufeff\n;;\n']))).toBe('EMPTY_FILE');
    expect(await code(await sheetXlsx(''))).toBe('EMPTY_FILE');
  });

  it('reports damaged packages', async () => {
    const good = await sheetXlsx(one);
    expect(await code(good.slice(0, good.size - 30))).toBe('CORRUPT_FILE');
    const broken = new Uint8Array(await good.arrayBuffer());
    broken.fill(0xff, 40, 80);
    expect(await code(new Blob([broken]))).toBe('CORRUPT_FILE');

    const files = xlsxFiles({ sheets: [{ name: 'S', data: one }] });
    const truncated = { ...files, 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row>' };
    expect(await code(await makeZip(truncated))).toBe('CORRUPT_FILE');
    delete files['xl/worksheets/sheet1.xml'];
    expect(await code(await makeZip(files))).toBe('CORRUPT_FILE');
    expect(await code(await sheetXlsx('<row><c t="s"><v>9</v></c></row>'))).toBe('CORRUPT_FILE');
  });

  it('asks for a newer browser without DecompressionStream', async () => {
    const file = await sheetXlsx(one);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await code(file)).toBe('UNSUPPORTED_BROWSER');
  });

  it('honours accept and maxFileSize', async () => {
    const csv = new Blob(['a,b']);
    expect(await code(csv, { accept: ['xlsx'] })).toBe('UNSUPPORTED_FILE');
    expect(await code(csv, { accept: ['tsv'] })).toBe('ok');
    expect(await code(await sheetXlsx(one), { accept: ['csv'] })).toBe('UNSUPPORTED_FILE');
    expect(await code(csv, { maxFileSize: 2 })).toBe('FILE_TOO_LARGE');
  });

  it('counts rows without the header', async () => {
    expect(await code(new Blob(['h\n1\n2\n\n']), { maxRows: 2 })).toBe('ok');
    expect(await code(new Blob(['h\n1\n2\n3']), { maxRows: 2 })).toBe('TOO_MANY_ROWS');
    expect(await code(await sheetXlsx('<row r="4"><c><v>1</v></c></row>'), { maxRows: 2 })).toBe(
      'TOO_MANY_ROWS',
    );
  });

  it('stops reading as soon as the row limit is passed', async () => {
    // The damage after the fourth row is never reached.
    const rows = one.repeat(4) + one.repeat(20_000) + '</broken>';
    expect(await code(await sheetXlsx(rows), { maxRows: 2 })).toBe('TOO_MANY_ROWS');
  });

  it('refuses grids that would exhaust memory', async () => {
    const wide = '<row r="1"><c r="XFD1"><v>1</v></c></row><row r="1000"><c><v>1</v></c></row>';
    expect(await code(await sheetXlsx(wide))).toBe('FILE_TOO_LARGE');
    expect(await code(await sheetXlsx('<row><c r="XFE1"><v>1</v></c></row>'))).toBe('CORRUPT_FILE');
  });

  it('caps the bytes really inflated, whatever the archive declares', async () => {
    const bomb = 'a'.repeat(2 * 1024 * 1024);
    const zip = await openZip(await makeZip({ bomb }, { declaredSize: 10 }), 1024 * 1024);
    const entry = zip.find('bomb');
    expect(entry?.declaredSize).toBe(10);
    const drain = async () => {
      for await (const chunk of zip.chunks(entry!)) expect(chunk.length).toBeGreaterThan(0);
    };
    await expect(drain()).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it('limits the size of a single XML value', async () => {
    const huge = `<row><c t="str"><v>${'a'.repeat(3 * 1024 * 1024)}</v></c></row>`;
    expect(await code(await sheetXlsx(huge))).toBe('FILE_TOO_LARGE');
  });
});
