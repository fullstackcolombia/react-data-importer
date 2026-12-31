import { describe, expect, it } from 'vitest';
import { parseFile } from '../src';
import { makeXlsx, makeZip, sheetXlsx, xlsxFiles, type XlsxSpec } from './zip-helper';

const rows = async (file: Blob) => (await parseFile(file)).sheets[0]?.rows;

describe('cell values', () => {
  it('reads shared, rich, inline and formula strings', async () => {
    const file = await sheetXlsx(
      `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c>
       <c r="C1" t="inlineStr"><is><r><t>in</t></r><r><t xml:space="preserve"> line</t></r></is></c>
       <c r="D1" t="str"><f>A1&amp;"x"</f><v>a &amp; &#241;_x000D_</v></c>
       <c r="E1" t="s"><v>2</v></c></row>`,
      {
        shared:
          '<si><t>plain</t></si><si><r><rPr><b/></rPr><t>Ri</t></r><r><t>ch</t></r><rPh sb="0" eb="1"><t>NO</t></rPh></si><si><t><![CDATA[<a&b>]]></t></si>',
      },
    );
    expect(await rows(file)).toEqual([['plain', 'Rich', 'in line', 'a & ñ\r', '<a&b>']]);
  });

  it('reads numbers, booleans, errors and cached formula results', async () => {
    const file = await sheetXlsx(
      `<row r="1"><c><v>1234.5</v></c><c t="b"><v>1</v></c><c t="b"><v>0</v></c>
       <c t="e"><v>#N/A</v></c><c><f>2*3</f><v>6</v></c><c><f>X()</f></c><c><v>-1E-2</v></c></row>`,
    );
    expect(await rows(file)).toEqual([[1234.5, true, false, null, 6, null, -0.01]]);
  });

  it('treats a formula error stored as text as an empty cell, but keeps typed text', async () => {
    const file = await sheetXlsx(
      `<row><c t="str"><f>1/0</f><v>#DIV/0!</v></c><c t="str"><f>A2</f><v>#1 choice</v></c>
       <c t="inlineStr"><is><t>#N/A</t></is></c></row>`,
    );
    expect(await rows(file)).toEqual([[null, '#1 choice', '#N/A']]);
  });

  it('reads the ISO values of the Strict Open XML format', async () => {
    const values = [
      '2026-03-31',
      '2026-03-31T12:59:59.9999941326677775',
      '18:00:00.000',
      'PT36H0M0.000S',
    ];
    const cells = values.map((value) => `<c t="d"><v>${value}</v></c>`).join('');
    expect(await rows(await sheetXlsx(`<row>${cells}</row>`))).toEqual([
      ['2026-03-31', '2026-03-31T13:00:00', '18:00:00', 1.5],
    ]);
  });

  it('keeps empty rows and cells in place and ignores styled empty ones', async () => {
    const file = await sheetXlsx(
      `<row r="2"><c r="B2"><v>1</v></c><c r="D2" s="0"/></row>
       <row r="4"><c r="A4"><v>2</v></c></row><row r="1048576"><c r="XFD1048576" s="0"/></row>`,
    );
    expect(await rows(file)).toEqual([
      [null, null],
      [null, 1],
      [null, null],
      [2, null],
    ]);
  });

  it('accepts prefixes, single quotes and cells without references', async () => {
    const file = await sheetXlsx(
      `<row><c t='inlineStr'><is><t>a</t></is></c><c><v>2</v></c></row><row><c r='C2'><v>3</v></c><c><v>4</v></c></row>`,
      { prefix: 'x' },
    );
    expect(await rows(file)).toEqual([
      ['a', 2, null, null],
      [null, null, 3, 4],
    ]);
  });

  const spec: XlsxSpec = {
    sheets: [{ name: 'Sheet1', data: '<row r="1"><c r="A1"><v>7</v></c></row>' }],
  };
  it.each([
    ['stored entries', { store: true }],
    ['data descriptors', { descriptors: true }],
  ])('reads %s', async (_, options) => {
    expect(await rows(await makeXlsx(spec, options))).toEqual([[7]]);
  });
});

describe('dates and number formats', () => {
  const formats: [number, string?][] = [
    [0],
    [14],
    [22],
    [164, 'dd/mm/yyyy;@'],
    [165, '[$-409]d\\-mmm\\-yy'],
    [166, '#,##0 "days"'],
    [167, '[Red]0.00'],
    [168, '[h]:mm'],
    [169, '00000'],
    [170, 'h:mm AM/PM'],
    [171, 'yyyy-mm-dd hh:mm:ss'],
    [172, 'mmmm'],
  ];
  const cell = (style: number, value: number) => `<c s="${style}"><v>${value}</v></c>`;
  const read = async (cells: string, date1904 = false) =>
    (await rows(await sheetXlsx(`<row>${cells}</row>`, { formats, date1904 })))?.[0];

  it('tells dates from other numbers by their format', async () => {
    const cells = [1, 3, 4, 5, 6, 7, 10, 11].map((style) => cell(style, 45_000.25)).join('');
    expect(await read(cells)).toEqual([
      '2023-03-15',
      '2023-03-15',
      '2023-03-15',
      45_000.25,
      45_000.25,
      45_000.25,
      '2023-03-15T06:00:00',
      '2023-03-15',
    ]);
  });

  it('rounds to seconds without floating point noise', async () => {
    expect(await read(cell(2, 46_000.5416666666) + cell(9, 0.5416666666))).toEqual([
      '2025-12-09T13:00:00',
      '13:00:00',
    ]);
  });

  it('follows the 1900 system, including its false leap day', async () => {
    const cells = [1, 59, 60, 61].map((serial) => cell(1, serial)).join('');
    expect(await read(cells)).toEqual(['1900-01-01', '1900-02-28', '1900-02-29', '1900-03-01']);
  });

  it('follows the 1904 system', async () => {
    expect(await read(cell(1, 0) + cell(1, 43_538), true)).toEqual(['1904-01-01', '2023-03-15']);
  });

  it('keeps leading zeros of zero padded codes', async () => {
    expect(await read(cell(8, 123) + cell(8, 1.5) + cell(0, 123))).toEqual(['00123', 1.5, 123]);
  });
});

describe('sheets', () => {
  const data = (value: string) => `<row><c t="inlineStr"><is><t>${value}</t></is></c></row>`;

  it.each([false, true])('lists visible worksheets in order (absolute: %s)', async (absolute) => {
    const file = await makeXlsx({
      absolute,
      sheets: [
        { name: 'B & C', data: data('1') },
        { name: 'hidden', data: data('2'), state: 'hidden' },
        { name: 'chart', data: '', chart: true },
        { name: 'very', data: data('3'), state: 'veryHidden' },
        { name: 'A', data: data('4') },
        { name: 'empty', data: '' },
      ],
    });
    expect((await parseFile(file)).sheets).toEqual([
      { name: 'B & C', rows: [['1']] },
      { name: 'A', rows: [['4']] },
      { name: 'empty', rows: [] },
    ]);
  });

  it('reads an XML part larger than one chunk', async () => {
    const many = Array.from({ length: 5000 }, (_, i) => data(`ñ€ ${i}`)).join('');
    const result = await rows(await sheetXlsx(many));
    expect(result).toHaveLength(5000);
    expect(result?.every((row, i) => row[0] === `ñ€ ${i}`)).toBe(true);
  });

  it('detects the type by content', async () => {
    const file = await sheetXlsx(data('a'));
    expect(await rows(new File([file], 'data.csv'))).toEqual([['a']]);
  });

  it('accepts a zip built from the raw parts', async () => {
    const files = xlsxFiles({ sheets: [{ name: 'S', data: data('a') }] });
    delete files['_rels/.rels'];
    expect(await rows(await makeZip(files))).toEqual([['a']]);
  });
});
