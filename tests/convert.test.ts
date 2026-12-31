import { describe, expect, it } from 'vitest';
import { validateRows, type CellValue, type ImportField, type ValidateOptions } from '../src';
import { parseDate } from '../src/core/convert/date';
import { parseNumber } from '../src/core/convert/number';

/** Converts one column and returns its values, with `'!'` where there is an issue. */
function column(
  values: CellValue[],
  field: Partial<ImportField>,
  options?: ValidateOptions,
): CellValue[] {
  // The second column keeps blank values from turning into ignored rows.
  const { rows } = validateRows(
    values.map((value) => [value, 'x']),
    [{ key: 'v', label: 'V', ...field }],
    { v: 0 },
    options,
  );
  return rows.map((row) => (row.issues.length ? '!' : (row.values.v ?? null)));
}

const formatsOf = (values: CellValue[], type: 'number' | 'date') =>
  validateRows(
    values.map((value) => [value]),
    [{ key: 'v', label: 'V', type }],
    { v: 0 },
  ).formats.v;

describe('ambiguous columns', () => {
  it('reads a lone separator before three digits as thousands and says so', () => {
    expect(column(['1,234', '5,678'], { type: 'number' })).toEqual([1234, 5678]);
    expect(formatsOf(['1,234', '5,678'], 'number')).toEqual({
      numberFormat: 'dot',
      ambiguous: true,
    });
    expect(formatsOf(['1.234', '5'], 'number')).toEqual({
      numberFormat: 'comma',
      ambiguous: true,
    });
  });

  it('keeps the default when both separators appear alone', () => {
    expect(formatsOf(['1,234', '1.234'], 'number')).toEqual({
      numberFormat: 'comma',
      ambiguous: true,
    });
  });

  it('flags a tied vote', () => {
    expect(formatsOf(['1,5', '1.5'], 'number')).toEqual({
      numberFormat: 'comma',
      ambiguous: true,
    });
    expect(formatsOf(['31/01/2026', '01/31/2026'], 'date')).toEqual({
      dateFormat: 'dmy',
      ambiguous: true,
    });
  });

  it('flags dates that read both ways, not the ones that cannot differ', () => {
    expect(formatsOf(['03/04/2026'], 'date')).toEqual({ dateFormat: 'dmy', ambiguous: true });
    expect(formatsOf(['03/03/2026', '2026-01-01'], 'date')).toEqual({ dateFormat: 'ymd' });
    expect(formatsOf(['12', '1500'], 'number')).toEqual({ numberFormat: 'comma' });
    expect(formatsOf(['1,5', '1,234'], 'number')).toEqual({ numberFormat: 'comma' });
  });
});

describe('numbers', () => {
  it('gives the same number for both notations', () => {
    expect(parseNumber('1.234.567,89', 'comma')).toBe(1_234_567.89);
    expect(parseNumber('1,234,567.89', 'dot')).toBe(1_234_567.89);
  });

  it.each([
    ['$ 1.234,50', 1234.5],
    ['COP 1.234', 1234],
    ['1\u00a0234\u00a0567,5', 1_234_567.5],
    ['-$ 1.000', -1000],
    ['$ -1.000', -1000],
    ['($1.000)', -1000],
    ['1.000-', -1000],
    ['+5', 5],
    [',5', 0.5],
    ['19%', 0.19],
    ['0', 0],
  ])('reads %j', (text, expected) => {
    expect(parseNumber(text, 'comma')).toBe(expected);
  });

  it.each(['1.23.4', '12.34,5', '0.123', '1,2,3', '1.234 567', '1e5', 'abc', '$', '5,', '--5', ''])(
    'rejects %j',
    (text) => expect(parseNumber(text, 'comma')).toBeNull(),
  );

  it('detects the format of each column from its unambiguous values', () => {
    const number = { type: 'number' } as const;
    expect(column(['1.234', '2.5'], number)).toEqual([1.234, 2.5]);
    expect(column(['1.234', '2,5'], number)).toEqual([1234, 2.5]);
    expect(column(['1,234', '1,234,567'], number)).toEqual([1234, 1_234_567]);
    expect(column(['1,234', '1.234'], number)).toEqual([1.234, 1234]);
    expect(column(['1,234'], number)).toEqual([1234]);
    expect(column(['1.234'], number, { numberFormat: 'dot' })).toEqual([1.234]);
  });

  it('lets numeric cells through and keeps integers whole', () => {
    expect(column([1.5, '2'], { type: 'number' })).toEqual([1.5, 2]);
    expect(column([3, 3.5, '1.000', '1,5', true], { type: 'integer' })).toEqual([
      3,
      '!',
      1000,
      '!',
      '!',
    ]);
  });
});

describe('dates', () => {
  it('checks the real calendar', () => {
    expect(parseDate('31/02/2026', 'dmy')).toBeNull();
    expect(parseDate('29/02/2024', 'dmy')).toBe('2024-02-29');
    expect(parseDate('29/02/2100', 'dmy')).toBeNull();
    expect(parseDate('29/02/2000', 'dmy')).toBe('2000-02-29');
    expect(parseDate('1900-02-29', 'ymd')).toBeNull();
  });

  it.each([
    ['1-3-2026', 'dmy', '2026-03-01'],
    ['03.01.2026', 'mdy', '2026-03-01'],
    ['2026/3/1', 'dmy', '2026-03-01'],
    ['2026-03-01T23:59:59', 'dmy', '2026-03-01'],
    ['1/3/2026 11:30 p. m.', 'dmy', '2026-03-01'],
    ['01/03/69', 'dmy', '2069-03-01'],
    ['01/03/70', 'dmy', '1970-03-01'],
    ['26/03/01', 'ymd', '2026-03-01'],
  ] as const)('reads %j as %s', (text, order, expected) => {
    expect(parseDate(text, order)).toBe(expected);
  });

  it.each(['1/2-2026', '1/2', '13:00:00', '1/13/2026', '1/1/126', 'ayer'])('rejects %j', (text) =>
    expect(parseDate(text, 'dmy')).toBeNull(),
  );

  it('detects the order per column and defaults to day first', () => {
    const date = { type: 'date' } as const;
    expect(column(['03/04/2026', '12/31/2026'], date)).toEqual(['2026-03-04', '2026-12-31']);
    expect(column(['03/04/2026'], date)).toEqual(['2026-04-03']);
    expect(column(['03/04/2026'], date, { dateFormat: 'mdy' })).toEqual(['2026-03-04']);
    expect(column(['2026-01-02', 46_000], date)).toEqual(['2026-01-02', '!']);
  });

  it('accepts a day-first value typed into a column detected as year first', () => {
    expect(parseDate('31/03/2026', 'ymd', true)).toBe('2026-03-31');
  });
});

describe('other types', () => {
  it('reads booleans in Spanish and English', () => {
    const words = ['Sí', 'si', 'YES', 'true', 'Verdadero', '1', 'x', 1, true];
    expect(column(words, { type: 'boolean' })).toEqual(words.map(() => true));
    const no = ['no', 'False', 'FALSO', '0', 0, false];
    expect(column(no, { type: 'boolean' })).toEqual(no.map(() => false));
    expect(column(['quizá', 2], { type: 'boolean' })).toEqual(['!', '!']);
  });

  it('returns the value of a select, matched by value or label', () => {
    const field = {
      type: 'select',
      options: [
        { value: 'CC', label: 'Cédula de ciudadanía' },
        { value: 'A+', label: 'A positivo' },
        { value: 'A-', label: 'A negativo' },
      ],
    } as const;
    const options = [...field.options];
    expect(
      column(['cc', 'cedula de  CIUDADANIA', 'a-', 'a+', 'A'], { type: 'select', options }),
    ).toEqual(['CC', 'CC', 'A-', 'A+', '!']);
  });

  it('trims and checks emails without backtracking', () => {
    expect(column([' a.b@c.co ', 'a@b', 'a b@c.co', 'a@@c.co'], { type: 'email' })).toEqual([
      'a.b@c.co',
      '!',
      '!',
      '!',
    ]);
    const started = performance.now();
    column([`a@${'a.'.repeat(120)}@`], { type: 'email' });
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('keeps identifiers as plain text', () => {
    expect(column([900_123_456, ' 00123 ', 1e21, 1.5e-7, false], {})).toEqual([
      '900123456',
      '00123',
      '1000000000000000000000',
      '0.00000015',
      'false',
    ]);
  });
});
