import { describe, expect, it } from 'vitest';
import { parseFile, suggestMapping, validateRows, type ImportField } from '../src';
import { detectHeaderRow } from '../src/core/match/header-row';

const fields: ImportField[] = [
  { key: 'nit', label: 'NIT', required: true, unique: true, pattern: /^\d{9}-\d$/ },
  { key: 'name', label: 'Razón social', required: true },
  { key: 'email', label: 'Correo', type: 'email', aliases: ['correo electrónico'] },
  { key: 'total', label: 'Valor total', type: 'number', min: 0, aliases: ['valor'] },
  { key: 'date', label: 'Fecha', type: 'date', aliases: ['fecha de factura'] },
];

// Fictitious data, written as a Spanish Excel would.
const FILE = [
  'Facturas de marzo;;;;',
  ';;;;',
  'NIT;Razón Social;Correo Electrónico;Valor Total;Fecha de Factura',
  '900123456-7;Comercial Ejemplo S.A.S.;pagos@ejemplo.co;$ 1.234.567,89;31/03/2026',
  '800987654-3;"Distribuciones Ñandú; Ltda.";;$ 500.000;01/04/2026',
  '900123456-7;Repetida;x@;-1;31/02/2026',
].join('\r\n');

describe('from file to validated rows', () => {
  it('imports a Colombian CSV', async () => {
    const [sheet] = (await parseFile(new Blob([FILE]))).sheets;
    const rows = sheet?.rows ?? [];
    const header = detectHeaderRow(rows);
    expect(header).toBe(2);
    const mapping = suggestMapping((rows[header] ?? []).map(String), fields);
    expect(mapping).toEqual({ nit: 0, name: 1, email: 2, total: 3, date: 4 });

    const result = validateRows(rows.slice(header + 1), fields, mapping, {
      firstRowNumber: header + 2,
    });
    expect(result.rows[0]).toEqual({
      row: 4,
      values: {
        nit: '900123456-7',
        name: 'Comercial Ejemplo S.A.S.',
        email: 'pagos@ejemplo.co',
        total: 1_234_567.89,
        date: '2026-03-31',
      },
      issues: [expect.objectContaining({ key: 'nit', code: 'unique' })],
    });
    expect(result.rows[1]?.values).toMatchObject({ email: null, total: 500_000 });
    expect(result.rows[2]?.issues.map(({ key, code }) => `${key}:${code}`)).toEqual([
      'nit:unique',
      'email:type',
      'total:min',
      'date:type',
    ]);
  });
});
