import { describe, expect, it } from 'vitest';
import { validateRows, type ImportField } from '../src';

const codes = (result: ReturnType<typeof validateRows>) =>
  result.issues.map((issue) => `${issue.row}:${issue.key}:${issue.code}`);

describe('validateRows', () => {
  it('applies one rule per cell, in order', () => {
    const fields: ImportField[] = [
      { key: 'code', label: 'Code', required: true, min: 3, max: 4, pattern: /^\d+$/g },
      { key: 'age', label: 'Age', type: 'integer', min: 18, max: 99 },
    ];
    const result = validateRows(
      [
        ['123', '20'],
        ['456', 'x'],
        ['  ', 17],
        ['12', 100],
        ['12345', null],
        ['abc', 30],
        ['789', 30],
      ],
      fields,
      { code: 0, age: 1 },
    );
    expect(codes(result)).toEqual([
      '3:age:type',
      '4:code:required',
      '4:age:min',
      '5:code:min',
      '5:age:max',
      '6:code:max',
      '7:code:pattern',
    ]);
    expect(result.rows[1]?.values).toEqual({ code: '456', age: 'x' });
    expect(result.issues[2]?.message).toBe('Age must be at least 18.');
    expect(result.issues[3]?.message).toBe('Code must be at least 3 characters.');
  });

  it('runs transform before the rules and validate with the whole row', () => {
    const fields: ImportField[] = [
      { key: 'nit', label: 'NIT', required: true, transform: (v) => String(v).replace(/\D/g, '') },
      { key: 'kind', label: 'Kind' },
      {
        key: 'note',
        label: 'Note',
        validate: (value, row) => (row.kind === 'x' && !value ? 'Note needed for x' : null),
      },
    ];
    const result = validateRows(
      [
        ['900.123', 'x', ''],
        ['abc', 'y', null],
      ],
      fields,
      { nit: 0, kind: 1, note: 2 },
    );
    expect(result.rows[0]?.values.nit).toBe('900123');
    expect(result.issues.map((issue) => issue.message)).toEqual([
      'Note needed for x',
      'NIT is required.',
    ]);
  });

  it('does not transform blank cells', () => {
    const fields: ImportField[] = [{ key: 'a', label: 'A', required: true, transform: String }];
    expect(codes(validateRows([[null, 'x']], fields, { a: 0 }))).toEqual(['2:a:required']);
  });

  it('turns exceptions of application rules into issues', () => {
    const boom = () => {
      throw new Error('boom');
    };
    const result = validateRows(
      [['a', 'b']],
      [
        { key: 'a', label: 'A', transform: boom },
        { key: 'b', label: 'B', validate: boom },
      ],
      { a: 0, b: 1 },
    );
    expect(codes(result)).toEqual(['2:a:custom', '2:b:custom']);
    expect(result.issues[0]?.message).toBe('A could not be checked.');
  });

  it('marks every repeated value and ignores blanks', () => {
    const result = validateRows(
      [['a@b.co'], ['A@B.CO '], [''], [null], ['c@d.co'], ['a@b.co']],
      [{ key: 'email', label: 'Email', unique: true }],
      { email: 0 },
    );
    expect(codes(result)).toEqual(['2:email:unique', '3:email:unique', '7:email:unique']);
  });

  it('skips blank rows keeping the numbering, and reports unmapped required fields', () => {
    const result = validateRows(
      [
        ['a', null],
        [' ', null],
        [null, null],
        ['b', 'z'],
      ],
      [
        { key: 'a', label: 'A' },
        { key: 'missing', label: 'Missing', required: true },
      ],
      { a: 0, missing: null },
      { firstRowNumber: 5 },
    );
    expect(codes(result)).toEqual(['5:missing:required', '8:missing:required']);
  });

  it('accepts translated messages and reports the formats applied', () => {
    const result = validateRows(
      [['x', '1,5', '12/31/2026']],
      [
        { key: 't', label: 'Total', type: 'number' },
        { key: 'u', label: 'Unit', type: 'number' },
        { key: 'd', label: 'Date', type: 'date' },
      ],
      { t: 0, u: 1, d: 2 },
      { messages: (code, { field, type }) => `${field}|${code}|${type}` },
    );
    expect(result.issues[0]).toMatchObject({
      message: 'Total|type|number',
      params: { field: 'Total', value: 'x' },
    });
    expect(result.formats).toEqual({
      t: { numberFormat: 'comma' },
      u: { numberFormat: 'comma' },
      d: { dateFormat: 'mdy' },
    });
  });
});
