/** A 50 000 × 10 table, shared by the tests and the performance script. */

export const LARGE_ROWS = 50_000;
const COLUMNS = 10;

const grid = <T>(build: (row: number, column: number) => T) =>
  Array.from({ length: LARGE_ROWS + 1 }, (_, r) =>
    Array.from({ length: COLUMNS }, (_, c) => build(r, c)),
  );

export const largeCsv = () =>
  grid((r, c) => `valor ${r}-${c}`)
    .map((row) => row.join(';'))
    .join('\n');

export const largeSheetData = () =>
  grid((r, c) => {
    const ref = String.fromCharCode(65 + c) + (r + 1);
    return c % 2
      ? `<c r="${ref}"><v>${r * c}</v></c>`
      : `<c r="${ref}" t="inlineStr"><is><t>valor ${r}-${c}</t></is></c>`;
  })
    .map((cells, r) => `<row r="${r + 1}">${cells.join('')}</row>`)
    .join('');
