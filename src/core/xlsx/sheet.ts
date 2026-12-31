/** Reads the cells of one worksheet into a row grid (RD-03). */
import { corrupt } from '../errors';
import { MAX_COLUMNS, type SheetBuilder } from '../sheet-builder';
import type { Task } from '../task';
import type { CellValue } from '../types';
import { cellValue, type CellContext, type RawCell } from './cell';
import { readPart } from './read-part';
import { createRichText } from './rich-text';
import type { XmlHandler } from './xml';
import type { ZipArchive, ZipEntry } from './zip';

/** Zero-based column of a reference such as `AB12`. */
function columnOf(reference: string): number {
  let column = 0;
  for (let i = 0; i < reference.length; i += 1) {
    const letter = reference.charCodeAt(i) - 64;
    if (letter < 1 || letter > 26) break;
    column = column * 26 + letter;
  }
  if (column < 1 || column > MAX_COLUMNS) throw corrupt('a cell is out of range');
  return column - 1;
}

/** Rows and cells without `r` follow the previous one. */
function sheetHandler(builder: SheetBuilder, context: CellContext): XmlHandler {
  const rich = createRichText();
  let cells: CellValue[] = [];
  let row = -1;
  let column = -1;
  let cell: RawCell | null = null;
  let inValue = false;

  return {
    open(name, { r, s, t }) {
      if (name === 'row') {
        row = r === undefined ? row + 1 : Number(r) - 1;
        if (!Number.isInteger(row) || row < 0) throw corrupt('a row number is invalid');
        cells = [];
        column = -1;
      } else if (name === 'c') {
        column = r === undefined ? column + 1 : columnOf(r);
        cell = { type: t ?? 'n', style: Number(s ?? 0), value: null, inline: '' };
        rich.reset();
      } else if (name === 'v' && cell) {
        inValue = true;
        cell.value = '';
      } else {
        rich.open(name);
      }
    },
    close(name) {
      if (name === 'row') {
        builder.addRow(row, cells);
      } else if (name === 'c' && cell) {
        cell.inline = rich.value();
        cells[column] = cellValue(cell, context);
        cell = null;
      } else if (name === 'v') {
        inValue = false;
      } else {
        rich.close(name);
      }
    },
    text(value) {
      if (inValue && cell) cell.value += value;
      else rich.text(value);
    },
  };
}

export async function readSheet(
  zip: ZipArchive,
  entry: ZipEntry,
  builder: SheetBuilder,
  context: CellContext,
  task: Task,
  onBytes: (count: number) => void,
): Promise<void> {
  await readPart(zip, entry, sheetHandler(builder, context), task, onBytes);
}
