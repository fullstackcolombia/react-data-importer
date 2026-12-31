/** One-shot validation without an interface (RD-07). */
import type { CellValue, ColumnMapping, ImportField } from '../types';
import { buildResult } from './model';
import type { ValidateOptions, ValidationResult } from './types';

/**
 * @param rows Data rows, without the header.
 * @param mapping Column of each field, as returned by `suggestMapping`.
 * @returns Converted values, issues and the formats applied. Completely blank rows are left out
 *   without changing the numbering of the others.
 */
export function validateRows(
  rows: CellValue[][],
  fields: ImportField[],
  mapping: ColumnMapping,
  options: ValidateOptions = {},
): ValidationResult {
  return buildResult(rows, fields, { ...options, mapping });
}
