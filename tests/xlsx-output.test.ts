import { describe, expect, it } from 'vitest';
import type { ImportField } from '../src';
import { errorRowsXlsx, templateXlsx } from '../src/core/xlsx/files';
import { columnName, STYLE, writeXlsx } from '../src/core/xlsx/write-xlsx';
import { crc32 } from '../src/core/xlsx/write-zip';
import { suggestMapping } from '../src/core/match/suggest-mapping';
import { parseFile } from '../src/core/parse-file';
import { validateRows } from '../src/core/validate/validate-rows';

const fields: ImportField[] = [
  { key: 'nit', label: 'NIT', required: true, example: '0900123' },
  { key: 'name', label: 'Razón social', example: 'Peñalosa & <Cía> "Ñandú"' },
  { key: 'email', label: 'Correo', type: 'email', example: 'ana@x.co' },
  { key: 'total', label: 'Cupo', type: 'number', example: '1.500.000,5' },
  { key: 'date', label: 'Fecha', type: 'date', example: '31/01/2026' },
  { key: 'active', label: 'Activo', type: 'boolean', example: 'Sí' },
  {
    key: 'kind',
    label: 'Régimen',
    type: 'select',
    options: [
      { value: 'r', label: 'Responsable' },
      { value: 'n', label: 'No responsable' },
    ],
    example: 'Responsable',
  },
];

/** Stored entries can be read as plain text. */
const source = async (blob: Blob) => new TextDecoder().decode(await blob.arrayBuffer());
const rowsOf = async (blob: Blob) => (await parseFile(blob)).sheets[0]!.rows;

async function reimport(blob: Blob) {
  const [header, ...data] = await rowsOf(blob);
  const mapping = suggestMapping(header!.map(String), fields);
  return validateRows(data, fields, mapping);
}

describe('xlsx writer', () => {
  it('computes the standard CRC-32 and column names', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });

  it('keeps any text, including characters XML cannot hold', async () => {
    const texts = ['=1+1', ' a ', '<&>"\'', 'line\r\nbreak', 'bad\u0001char', '_x0041_', '😀', ''];
    const blob = writeXlsx(
      [{ header: 'T' }],
      [...texts, 5, true].map((value) => [{ value }]),
    );
    const rows = await rowsOf(blob);
    expect(rows.slice(1).map((row) => row[0])).toEqual([...texts.slice(0, -1), null, 5, true]);
    const xml = await source(blob);
    expect(xml).toContain('bad_x0001_char');
    expect(xml).not.toContain('<f>');
    expect(xml).not.toContain("'=1+1");
  });
});

describe('template', () => {
  it('writes text columns, a real number and date, and lists', async () => {
    const blob = templateXlsx(fields, { yes: 'Sí', no: 'No' });
    const xml = await source(blob);
    expect(xml).toContain(`width="12" customWidth="1" style="${STYLE.text}"`);
    expect(xml.match(/<col [^>]*style=/g)).toHaveLength(3);
    expect(xml).toContain('state="frozen"');
    expect(xml).toContain('<formula1>"Sí,No"</formula1>');
    expect(xml).toContain('<formula1>"Responsable,No responsable"</formula1>');
    const [header, example] = await rowsOf(blob);
    expect(header).toEqual(fields.map((field) => field.label));
    expect(example?.slice(0, 5)).toEqual([
      '0900123',
      'Peñalosa & <Cía> "Ñandú"',
      'ana@x.co',
      1500000.5,
      '2026-01-31',
    ]);
  });

  it('imports its own sample row without errors', async () => {
    const result = await reimport(templateXlsx(fields));
    expect(result.issues).toEqual([]);
    expect(result.rows[0]?.values).toMatchObject({ nit: '0900123', total: 1500000.5, kind: 'r' });
  });

  it('keeps an example it cannot convert as text, and leaves out impossible lists', async () => {
    const odd: ImportField[] = [
      { key: 'n', label: 'N', type: 'number', example: 'about 5' },
      { key: 'd', label: 'D', type: 'date', example: '01/01/1899' },
      { key: 's', label: 'S', type: 'select', options: [{ value: '1', label: 'a, b' }] },
      {
        key: 'l',
        label: 'L',
        type: 'select',
        options: [{ value: '1', label: 'x'.repeat(256) }],
      },
    ];
    const blob = templateXlsx(odd);
    expect(await source(blob)).not.toContain('<dataValidation');
    expect((await rowsOf(blob))[1]?.slice(0, 2)).toEqual(['about 5', '01/01/1899']);
    expect(await rowsOf(templateXlsx([{ key: 'a', label: 'A' }]))).toEqual([['A']]);
  });
});

describe('rows with errors', () => {
  const values = {
    nit: '0900123',
    name: '=1+1',
    email: 'bad',
    total: 12.5,
    date: '2026-01-31',
    active: true,
    kind: 'Responsable',
  };
  const file = () =>
    errorRowsXlsx(
      fields,
      [{ row: 4, values, issues: [{ row: 4, key: 'email', code: 'type', message: 'Mal.' }] }],
      { rowHeader: 'Fila', issuesHeader: 'Errores' },
    );

  it('writes raw values, the row number and the reasons', async () => {
    const [header, row] = await rowsOf(file());
    expect(header).toEqual(['Fila', ...fields.map((field) => field.label), 'Errores']);
    expect(row).toEqual([4, ...Object.values(values), 'Correo: Mal.']);
  });

  it('can be corrected and imported again despite the extra columns', async () => {
    const [header, row] = await rowsOf(file());
    const corrected = row!.map((value, i) => (header![i] === 'Correo' ? 'ana@x.co' : value));
    const fixed = writeXlsx(
      header!.map((name) => ({ header: String(name) })),
      [corrected.map((value) => ({ value }))],
    );
    const result = await reimport(fixed);
    expect(result.issues).toEqual([]);
    expect(result.rows[0]?.values).toMatchObject({ email: 'ana@x.co', name: '=1+1' });
  });
});
