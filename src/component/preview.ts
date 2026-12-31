/**
 * Samples and format detection of one column (RD-10). Detection reads the whole column in
 * slices, with the same collector the model uses, so both always agree.
 */
import { createVote, type FieldFormat, type FormatOptions } from '../core/convert/format';
import type { Task } from '../core/task';
import type { CellValue, ImportField } from '../core/types';
import { cellText, isBlank } from '../core/values';

const SAMPLES = 3;
/** Rows read between two chances to yield. */
const BATCH = 200;

export function columnSamples(rows: CellValue[][], column: number): string[] {
  const samples: string[] = [];
  for (let i = 0; i < rows.length && samples.length < SAMPLES; i += 1) {
    const value = rows[i]?.[column] ?? null;
    if (!isBlank(value)) samples.push(cellText(value));
  }
  return samples;
}

export interface ColumnScan {
  format: FieldFormat;
  /** A real value of an ambiguous column. */
  doubt?: string;
}

export async function scanColumn(
  rows: CellValue[][],
  column: number,
  field: ImportField,
  options: FormatOptions,
  task: Task,
): Promise<ColumnScan> {
  const vote = createVote(field, options);
  for (let i = 0; i < rows.length; i += 1) {
    vote.add(rows[i]?.[column]);
    if (i % BATCH === 0) await task.checkpoint();
  }
  const format = vote.result();
  return { format, doubt: format.ambiguous ? vote.doubt() : undefined };
}
