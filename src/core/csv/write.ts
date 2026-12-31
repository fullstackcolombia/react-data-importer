/**
 * CSV that Excel opens with accents and columns intact (RD-08): UTF-8 BOM and CRLF. Text that a
 * spreadsheet would run as a formula is prefixed with an apostrophe; plain signed numbers such
 * as `-5` are left alone, but `+57 300 123 4567` is not a plain number and is prefixed.
 */
import type { CellValue } from '../types';
import { cellText } from '../values';

export interface CsvOptions {
  /** `,` by default. */
  delimiter?: ',' | ';' | '\t';
}

const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER =
  /^[+-]?(?:\d+(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?)%?$/;
/** Every delimiter is quoted, so another regional setting cannot split a cell into formulas. */
const NEEDS_QUOTES = /[",;\t\r\n]|^ | $/;

function escapeCell(value: CellValue): string {
  let text = cellText(value);
  if (typeof value === 'string' && FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) {
    text = `'${text}`;
  }
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** @returns The file content, starting with a byte order mark. */
export function toCsv(rows: CellValue[][], { delimiter = ',' }: CsvOptions = {}): string {
  const lines = rows.map((row) => row.map(escapeCell).join(delimiter));
  return `\ufeff${lines.map((line) => `${line}\r\n`).join('')}`;
}
