/** The template and the rows with errors as `.xlsx` (RD-08). */
import { convertValue } from '../convert/convert';
import { createVote, type FormatOptions } from '../convert/format';
import { describeIssue, type ErrorRow } from '../csv/files';
import type { ImportField } from '../types';
import { STYLE, writeXlsx, type XlsxCell, type XlsxColumn } from './write-xlsx';

export interface TemplateOptions extends FormatOptions {
  /** Texts offered for `boolean` fields. */
  yes?: string;
  no?: string;
}

const isText = (field: ImportField) => (field.type ?? 'text') === 'text' || field.type === 'email';

/** Excel counts days from here; earlier dates are off by one in it, so they stay as text. */
const EPOCH = Date.UTC(1899, 11, 30);
const FIRST_SAFE_DATE = '1900-03-01';

/**
 * The example as the importer itself would read it, so the sample row imports without errors.
 * What cannot be read is written as given.
 */
function exampleCell(field: ImportField, options: FormatOptions): XlsxCell {
  const example = field.example ?? '';
  if (isText(field)) return { value: example, style: STYLE.text };
  const { type } = field;
  if (type !== 'number' && type !== 'integer' && type !== 'date') return { value: example };
  const vote = createVote(field, options);
  vote.add(example);
  const value = example.trim() === '' ? undefined : convertValue(example, field, vote.result());
  if (typeof value === 'number') return { value };
  if (type === 'date' && typeof value === 'string' && value >= FIRST_SAFE_DATE) {
    const serial = (Date.parse(value) - EPOCH) / 86_400_000;
    return { value: serial, style: STYLE.date };
  }
  return { value: example };
}

function listOf(field: ImportField, { yes, no }: TemplateOptions): string[] | undefined {
  if (field.type === 'select') return field.options?.map((option) => option.label);
  if (field.type !== 'boolean' || !yes || !no) return undefined;
  // Only words the importer understands.
  const known = [yes, no].every((word) => convertValue(word, field, {}) !== undefined);
  return known ? [yes, no] : undefined;
}

const columnOf = (field: ImportField): XlsxColumn => ({
  header: field.label,
  style: isText(field) ? STYLE.text : undefined,
});

export function templateXlsx(fields: ImportField[], options: TemplateOptions = {}): Blob {
  const columns = fields.map((field) => ({ ...columnOf(field), list: listOf(field, options) }));
  const hasExample = fields.some((field) => field.example);
  const rows = hasExample ? [fields.map((field) => exampleCell(field, options))] : [];
  return writeXlsx(columns, rows);
}

/** Raw values as they were read or typed, with the row number and the reasons. */
export function errorRowsXlsx(
  fields: ImportField[],
  rows: ErrorRow[],
  { rowHeader, issuesHeader }: { rowHeader: string; issuesHeader: string },
): Blob {
  const labels = new Map(fields.map((field) => [field.key, field.label]));
  const columns = [{ header: rowHeader }, ...fields.map(columnOf), { header: issuesHeader }];
  const body = rows.map(({ row, values, issues }) => [
    { value: row },
    ...fields.map((field) => ({
      value: values[field.key] ?? null,
      style: isText(field) ? STYLE.text : undefined,
    })),
    {
      value: issues
        .map((issue) => describeIssue(labels.get(issue.key) ?? issue.key, issue.message))
        .join(' | '),
    },
  ]);
  return writeXlsx(columns, body);
}
