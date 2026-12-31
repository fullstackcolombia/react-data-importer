import { describe, expect, it } from 'vitest';
import { suggestMapping, type ImportField } from '../src';
import { detectHeaderRow } from '../src/core/match/header-row';

const fields: ImportField[] = [
  { key: 'nit', label: 'NIT' },
  { key: 'name', label: 'Razón social', aliases: ['nombre'] },
  { key: 'email', label: 'E-mail', aliases: ['correo electronico'] },
  { key: 'city', label: 'Ciudad' },
];

describe('detectHeaderRow', () => {
  it('skips titles and blank lines', () => {
    const rows = [
      ['Listado de clientes', null, null, null],
      ['Generado:', '2026-03-31', null, null],
      [null, null, null, null],
      ['NIT', 'Nombre', null, 'Ciudad'],
      ['900', 'A', 'x', 'Cali'],
    ];
    expect(detectHeaderRow(rows)).toBe(3);
  });

  it('takes the first row of narrow or empty tables', () => {
    expect(detectHeaderRow([[null], ['email'], ['a@b.co']])).toBe(1);
    expect(detectHeaderRow([['a', 'b']])).toBe(0);
    expect(detectHeaderRow([])).toBe(0);
  });
});

describe('suggestMapping', () => {
  it('matches by key, label and alias ignoring accents, case and punctuation', () => {
    const headers = ['Correo Electrónico', 'RAZON_SOCIAL:', 'n.i.t', '  ciudad  '];
    expect(suggestMapping(headers, fields)).toEqual({ nit: 2, name: 1, email: 0, city: 3 });
    expect(suggestMapping(['Nit'], fields).nit).toBe(0);
  });

  it('understands camelCase and snake_case', () => {
    const field = [{ key: 'firstName', label: 'Primer nombre' }];
    expect(suggestMapping(['first_name'], field)).toEqual({ firstName: 0 });
    expect(suggestMapping(['FirstName'], field)).toEqual({ firstName: 0 });
  });

  it('approximates long words only', () => {
    expect(suggestMapping(['Razon socail', 'Cuidad', 'Nitt'], fields)).toMatchObject({
      name: 0,
      city: 1,
      nit: null,
    });
    const address = [{ key: 'address1', label: 'Dirección 1' }];
    expect(suggestMapping(['Dirección 2'], address)).toEqual({ address1: null });
    expect(suggestMapping(['Social razon'], fields).name).toBe(0);
  });

  it('lets an exact match win over an approximate one in any field order', () => {
    const list = [
      { key: 'a', label: 'Telefonos' },
      { key: 'b', label: 'Telefono' },
    ];
    expect(suggestMapping(['Telefono'], list)).toEqual({ a: null, b: 0 });
    expect(suggestMapping(['Telefono'], [...list].reverse())).toEqual({ a: null, b: 0 });
  });

  it('never uses a column twice and survives empty or repeated headers', () => {
    const list = [
      { key: 'a', label: 'Nombre' },
      { key: 'b', label: 'Otro', aliases: ['nombre'] },
      { key: 'c', label: '' },
    ];
    expect(suggestMapping(['', 'Nombre', 'Nombre', ''], list)).toEqual({ a: 1, b: 2, c: null });
    expect(suggestMapping(['Nombre'], list)).toEqual({ a: 0, b: null, c: null });
    expect(suggestMapping([], list)).toEqual({ a: null, b: null, c: null });
  });
});
