/** Finds the header row below titles and blank lines (RD-05). */
import type { CellValue } from '../types';
import { isBlank } from '../values';

const SCANNED_ROWS = 20;
/** Share of the table width a row must fill to be taken as the header. */
const MIN_FILL = 0.6;

/** @returns Zero-based index of the first row wide enough to be a header; 0 if there is none. */
export function detectHeaderRow(rows: CellValue[][]): number {
  const filled = rows
    .slice(0, SCANNED_ROWS)
    .map((row) => row.reduce<number>((count, cell) => count + (isBlank(cell) ? 0 : 1), 0));
  const width = Math.max(0, ...filled);
  const needed = Math.max(Math.min(width, 2), Math.ceil(width * MIN_FILL));
  return Math.max(
    0,
    filled.findIndex((count) => count > 0 && count >= needed),
  );
}
