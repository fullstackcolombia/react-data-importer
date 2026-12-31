/** The files offered to the user: an empty template and the rows with errors (RD-08). */
import type { CellIssue, CellValue, ImportField } from '../types';
import { cellText } from '../values';
import { toCsv, type CsvOptions } from './write';

export interface ErrorRow {
  /** Number the user sees. */
  row: number;
  /** Raw values by field key, as in the file or as typed. */
  values: Record<string, CellValue>;
  issues: CellIssue[];
}

export interface ErrorCsvOptions extends CsvOptions {
  rowHeader?: string;
  issuesHeader?: string;
}

/** The message, preceded by the field's name unless it already says it. */
export function describeIssue(label: string, message: string): string {
  return message.toLowerCase().includes(label.toLowerCase()) ? message : `${label}: ${message}`;
}

/** Labels as header and one row with the examples. */
export function templateCsv(fields: ImportField[], options?: CsvOptions): string {
  return toCsv(
    [fields.map((field) => field.label), fields.map((field) => field.example ?? '')],
    options,
  );
}

export function errorRowsCsv(
  fields: ImportField[],
  rows: ErrorRow[],
  { rowHeader = 'Row', issuesHeader = 'Errors', delimiter = ',' }: ErrorCsvOptions = {},
): string {
  // A semicolon file is read by a spreadsheet that expects decimal commas.
  const raw = (value: CellValue) =>
    delimiter === ';' && typeof value === 'number' ? cellText(value).replace('.', ',') : value;
  const labels = new Map(fields.map((field) => [field.key, field.label]));
  const header = [rowHeader, ...fields.map((field) => field.label), issuesHeader];
  const body = rows.map(({ row, values, issues }) => [
    row,
    ...fields.map((field) => raw(values[field.key] ?? null)),
    issues
      .map((issue) => describeIssue(labels.get(issue.key) ?? issue.key, issue.message))
      .join(' | '),
  ]);
  return toCsv([header, ...body], { delimiter });
}
