import { describe, expect, it } from 'vitest';
import { parseFile } from '../src';
import { EXCEL_STRICT, EXCEL_XLSX, GOOGLE_SHEETS, LIBREOFFICE, OPENPYXL_1904 } from './real-files';

const read = async (base64: string) =>
  (await parseFile(new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))]))).sheets;

describe('workbooks written by real applications', () => {
  it.each([
    ['Excel', EXCEL_XLSX],
    ['Excel Strict Open XML', EXCEL_STRICT],
  ])('reads what %s shows', async (_, file) => {
    const [data, second, ...rest] = await read(file);
    expect(rest).toEqual([]);
    expect(data?.name).toBe('Datos & más');
    expect(data?.rows).toHaveLength(4);
    expect(data?.rows[1]).toEqual([
      'Peña <&> "x"\nlinea',
      12345,
      0.1,
      true,
      '2026-03-31',
      '2026-03-31T13:00:00',
      '18:00:00',
      1.5,
      '00123',
      null,
      24690,
      'negrita normal',
    ]);
    expect(data?.rows[3]?.[1]).toBe('tras fila vacia');
    expect(second?.name).toBe('Segunda');
    expect(second?.rows[2]).toEqual([null, null, 'c3']);
  });

  it.each([
    ['Google Sheets', GOOGLE_SHEETS, 'Hoja 1', 'Hoja 2'],
    ['LibreOffice', LIBREOFFICE, 'Clientes & más', 'Segunda'],
  ])('reads what %s shows', async (_, file, firstName, secondName) => {
    const sheets = await read(file);
    expect(sheets.map(({ name }) => name)).toEqual([firstName, secondName]);
    const rows = sheets[0]?.rows ?? [];
    expect(rows).toHaveLength(5);
    expect(rows[1]?.slice(0, 10)).toEqual([
      '900123456-7',
      'Comercial Ñandú S.A.S.',
      1234567.89,
      '2026-03-31',
      true,
      2469135.78,
      '00123',
      '2026-03-31T13:05:09',
      '18:00:00',
      0.15,
    ]);
    expect(rows[2]?.slice(0, 5)).toEqual([
      '800987654-3',
      'Peña <&> "x"',
      -500,
      '2026-04-01',
      false,
    ]);
    expect(rows[3]?.every((cell) => cell === null)).toBe(true);
    // The sheet shows #DIV/0! in the sixth column: error cells are empty.
    expect(rows[4]?.slice(0, 6)).toEqual([null, 'tras fila vacía', null, null, null, null]);
    expect(sheets[1]?.rows).toEqual([['Segunda']]);
  });

  it('keeps line breaks and text formulas of LibreOffice', async () => {
    const [sheet] = await read(LIBREOFFICE);
    expect(sheet?.rows[1]?.[10]).toBe('línea uno\nlínea dos');
    expect(sheet?.rows[2]?.[5]).toBe('900123456-7 ok');
  });

  it('reads openpyxl dates in the 1904 system', async () => {
    const [sheet] = await read(OPENPYXL_1904);
    expect(sheet?.rows[0]).toEqual([
      'Peña',
      7,
      2.5,
      true,
      '2026-03-31',
      '2026-03-31T13:05:09',
      '18:00:00',
    ]);
  });
});
