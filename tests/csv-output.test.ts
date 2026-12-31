import { describe, expect, it } from 'vitest';
import { parseFile, toCsv } from '../src';
import { errorRowsCsv, templateCsv } from '../src/core/csv/files';

const lines = (csv: string) => csv.slice(1).split('\r\n').slice(0, -1);

describe('toCsv', () => {
  it('writes a BOM, CRLF and quotes only where needed', () => {
    const csv = toCsv([['Año', 'a,b', 'say "hi"', 'x\ny', null, true, 1.5, ' s ']]);
    expect(csv).toBe('\ufeffAño,"a,b","say ""hi""","x\ny",,true,1.5," s "\r\n');
    expect(toCsv([['a;b', 'c']], { delimiter: ';' })).toBe('\ufeff"a;b";c\r\n');
  });

  it.each(['=1+1', '+57 300 123 4567', '-1+1', '@SUM(A1)', '\t=1', '\r=1', '-cmd|x'])(
    'neutralises %j',
    (text) => {
      expect(
        toCsv([[text]])
          .slice(1)
          .replace(/^"/, ''),
      ).toMatch(/^'/);
    },
  );

  it.each(['-5', '+5', '-1.234.567,89', '-1,234.5', '-19%', 'a=1'])('leaves %j alone', (text) => {
    expect(toCsv([[text]])).not.toContain("'");
  });

  it('leaves real numbers alone', () => {
    expect(lines(toCsv([[-5, 1e21]]))).toEqual(['-5,1000000000000000000000']);
  });

  it('round trips through parseFile', async () => {
    const rows = [
      ['Señor, "Ñ"', 'uno\r\ndos'],
      ['00123', 'ü;|'],
    ];
    const { sheets } = await parseFile(new Blob([toCsv(rows, { delimiter: ';' })]));
    expect(sheets[0]?.rows).toEqual(rows);
  });
});

describe('downloadable files', () => {
  const fields = [
    { key: 'name', label: 'Nombre', example: 'Ana' },
    { key: 'total', label: 'Total' },
  ];

  it('writes the template with labels and examples', () => {
    expect(lines(templateCsv(fields, { delimiter: ';' }))).toEqual(['Nombre;Total', 'Ana;']);
  });

  it('writes the rows with errors, their numbers and reasons', () => {
    const issues = [
      { row: 4, key: 'name', code: 'required', message: 'Nombre is required.' },
      { row: 4, key: 'total', code: 'type', message: '=bad' },
    ] as const;
    const csv = errorRowsCsv(fields, [{ row: 4, values: { total: 1.5 }, issues: [...issues] }], {
      delimiter: ';',
      rowHeader: 'Fila',
      issuesHeader: 'Motivo',
    });
    expect(lines(csv)).toEqual([
      'Fila;Nombre;Total;Motivo',
      '4;;"1,5";Nombre is required. | Total: =bad',
    ]);
  });
});
