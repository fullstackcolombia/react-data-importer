/** The part of a parsed sheet that will be imported, according to the header row chosen (RD-09). */
import { detectHeaderRow } from '../core/match/header-row';
import type { CellValue, ParsedSheet } from '../core/types';
import { cellText, isBlank } from '../core/values';
import { fill } from './labels';

export interface Source {
  /** Changes with every file read. */
  id: number;
  name: string;
  size: number;
  /** Sheets that hold data. */
  sheets: ParsedSheet[];
}

export interface Selection {
  sheet: number;
  /** Zero-based; `null` when the file has no header row. */
  header: number | null;
}

export interface Table {
  /** Identifies file, sheet and header: a new key means new data. */
  key: string;
  headers: string[];
  rows: CellValue[][];
  firstRowNumber: number;
}

export function columnLetter(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest ? columnLetter(rest - 1) : '') + String.fromCharCode(65 + (index % 26));
}

/** @param columnName Text for columns without a header, with a `{letter}` placeholder. */
export function buildTable(
  source: Source,
  { sheet, header }: Selection,
  columnName: string,
): Table {
  const all = source.sheets[sheet]?.rows ?? [];
  const width = all[0]?.length ?? 0;
  const headers = Array.from({ length: width }, (_, column) => {
    const text = header === null ? '' : cellText(all[header]?.[column] ?? null).trim();
    return text || fill(columnName, { letter: columnLetter(column) });
  });
  return {
    key: `${source.id}/${sheet}/${header}`,
    headers,
    rows: header === null ? all : all.slice(header + 1),
    firstRowNumber: header === null ? 1 : header + 2,
  };
}

/** A header is clear when every column has its own text and there is data below it. */
export function isHeaderClear(rows: CellValue[][], header: number): boolean {
  const cells = rows[header] ?? [];
  const names = cells.map((cell) => (typeof cell === 'string' ? cell.trim().toLowerCase() : ''));
  return (
    rows.length > header + 1 &&
    cells.every((cell) => !isBlank(cell)) &&
    names.every((name) => name !== '') &&
    new Set(names).size === names.length
  );
}

export const initialSelection = (source: Source): Selection => ({
  sheet: 0,
  header: detectHeaderRow(source.sheets[0]?.rows ?? []),
});
