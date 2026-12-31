/** Data types of the public contract (RD-01). No React and no DOM here. */
import type { IssueParams } from './validate/messages';

export type CellValue = string | number | boolean | null;

export type FieldType = 'text' | 'number' | 'integer' | 'boolean' | 'date' | 'email' | 'select';

/** Which character is the decimal separator. */
export type NumberFormat = 'auto' | 'dot' | 'comma';

export type DateFormat = 'auto' | 'dmy' | 'mdy' | 'ymd';

export type FileKind = 'csv' | 'tsv' | 'xlsx';

export interface ImportField {
  key: string;
  label: string;
  /** Defaults to `'text'`. */
  type?: FieldType;
  required?: boolean;
  /** No repeated values inside the file. */
  unique?: boolean;
  /** Other header names that are recognised. */
  aliases?: string[];
  /** Choices of a `'select'` field. */
  options?: { value: string; label: string }[];
  /** Lower bound of the value, or of the length for text. */
  min?: number;
  /** Upper bound of the value, or of the length for text. */
  max?: number;
  pattern?: RegExp;
  description?: string;
  /** Sample value written in the template. */
  example?: string;
  /** Runs before validation. */
  transform?: (value: CellValue) => CellValue;
  validate?: (value: CellValue, row: Record<string, CellValue>) => string | null;
}

export type IssueCode =
  'required' | 'type' | 'min' | 'max' | 'pattern' | 'option' | 'unique' | 'custom' | 'server';

export interface CellIssue {
  row: number;
  key: string;
  message: string;
  code: IssueCode;
  /** Data behind the message, to translate it. Absent in issues sent by a server. */
  params?: IssueParams;
}

/** Field key to column index. */
export type ColumnMapping = Record<string, number | null>;

export interface ImportResult<T> {
  /** Valid rows only. */
  rows: T[];
  /** Row number in the file of each entry of `rows`, to report server issues against. */
  rowNumbers: number[];
  skipped: { row: number; values: Record<string, CellValue>; issues: CellIssue[] }[];
  file: { name: string; size: number; sheet: string | null };
  mapping: ColumnMapping;
}

export interface ParsedSheet {
  /** Empty for delimited text files, which have no sheets. */
  name: string;
  /** Rectangular; empty cells are `null` and the header row, if any, is included. */
  rows: CellValue[][];
}

export interface ParsedWorkbook {
  sheets: ParsedSheet[];
}

export interface ParseOptions {
  /** Accepted kinds; all three by default. Text files pass when `csv` or `tsv` is listed. */
  accept?: FileKind[];
  /** In bytes; 10 MB by default. */
  maxFileSize?: number;
  /** Per sheet, not counting the header row; 50 000 by default. */
  maxRows?: number;
  signal?: AbortSignal;
  /** Called with a fraction from 0 to 1. */
  onProgress?: (fraction: number) => void;
}
