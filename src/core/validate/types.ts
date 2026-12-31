/** Input and output of validation (RD-07). */
import type { FieldFormat, FormatOptions } from '../convert/format';
import type { CellIssue, CellValue, ColumnMapping } from '../types';
import type { MessageProvider } from './messages';

export interface ValidateOptions extends FormatOptions {
  /** Number the user sees for the first row given; 2 by default, right below a header. */
  firstRowNumber?: number;
  /** Texts of the issues; English by default. */
  messages?: MessageProvider;
}

/** Format applied to each number or date field, by key. */
export type ColumnFormats = Record<
  string,
  Pick<FieldFormat, 'numberFormat' | 'dateFormat' | 'ambiguous'>
>;

export interface ValidatedRow {
  /** Number the user sees. */
  row: number;
  /** Converted values by field key; the raw value where conversion failed. */
  values: Record<string, CellValue>;
  issues: CellIssue[];
}

export interface ValidationResult {
  /** Every row that is not completely blank. */
  rows: ValidatedRow[];
  /** All issues, in row and field order. */
  issues: CellIssue[];
  formats: ColumnFormats;
}

export interface ModelOptions extends ValidateOptions {
  mapping: ColumnMapping;
}
