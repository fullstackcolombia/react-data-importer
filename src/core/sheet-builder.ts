/**
 * Collects the rows of one sheet (RD-04). Only rows holding a value are stored, so styled but
 * empty rows at the end of a spreadsheet neither appear nor count against `maxRows`.
 */
import { corrupt, DataImporterError } from './errors';
import type { Task } from './task';
import type { CellValue } from './types';

/** Excel's own limits; anything beyond them is not a real spreadsheet. */
export const MAX_SHEET_ROWS = 1_048_576;
export const MAX_COLUMNS = 16_384;
/** Guards memory against sparse files whose padded grid would be huge. */
const MAX_CELLS = 5_000_000;

export interface SheetBuilder {
  /**
   * @param index Zero-based position in the sheet; skipped positions become empty rows.
   * @param cells May be sparse; `null`, `''` and holes are empty cells.
   */
  addRow(index: number, cells: CellValue[]): void;
  /** Pads every row to the widest one and returns the grid. */
  finish(task: Task): Promise<CellValue[][]>;
}

const isEmpty = (value: CellValue | undefined) =>
  value === null || value === '' || value === undefined;

export function createSheetBuilder(maxRows: number): SheetBuilder {
  const rows: CellValue[][] = [];
  let width = 0;

  return {
    addRow(index, cells) {
      let length = cells.length;
      while (length > 0 && isEmpty(cells[length - 1])) length -= 1;
      if (length === 0) return;
      // The header row is not counted.
      if (index > maxRows) {
        throw new DataImporterError('TOO_MANY_ROWS', `The file has more than ${maxRows} rows.`);
      }
      if (index >= MAX_SHEET_ROWS) throw corrupt('a row is out of range');
      width = Math.max(width, length);
      if (width > MAX_COLUMNS || width * (index + 1) > MAX_CELLS) {
        throw new DataImporterError('FILE_TOO_LARGE', 'The file has too many cells.');
      }
      while (rows.length < index) rows.push([]);
      const row = cells.slice(0, length);
      for (let column = 0; column < length; column += 1) {
        if (isEmpty(row[column])) row[column] = null;
      }
      rows[index] = row;
    },
    async finish(task) {
      if (width * rows.length > MAX_CELLS) {
        throw new DataImporterError('FILE_TOO_LARGE', 'The file has too many cells.');
      }
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index] as CellValue[];
        while (row.length < width) row.push(null);
        if (index % 500 === 0) await task.checkpoint();
      }
      return rows;
    },
  };
}
