/**
 * Runs every rule that depends on a single row (RD-07), in this order: conversion, `transform`,
 * required, type, min/max, pattern, option and `validate`. Uniqueness is the model's job.
 */
import { convertValue } from '../convert/convert';
import type { FieldFormat } from '../convert/format';
import type { CellValue, ImportField, IssueCode } from '../types';
import { isBlank } from '../values';
import type { IssueParams } from './messages';

export interface Problem {
  code: IssueCode;
  params: IssueParams;
}

export interface RowState {
  /** Converted values in field order; the raw value where conversion failed. */
  values: CellValue[];
  /** Problems found before uniqueness. */
  basic: (Problem | null)[];
  /** Results of `validate`, which uniqueness takes precedence over. */
  custom: (Problem | null)[];
}

const problem = (field: ImportField, code: IssueCode, extra?: Partial<IssueParams>): Problem => ({
  code,
  params: { field: field.label, type: field.type ?? 'text', ...extra },
});

/** `min` and `max` bound numbers by value and text by length. */
function checkRange(value: CellValue, field: ImportField): Problem | null {
  const type = field.type ?? 'text';
  const length = type === 'text' || type === 'email';
  if (!length && type !== 'number' && type !== 'integer') return null;
  const size = length ? String(value).length : Number(value);
  const bounds = { min: field.min, max: field.max, length };
  if (field.min !== undefined && size < field.min) return problem(field, 'min', bounds);
  if (field.max !== undefined && size > field.max) return problem(field, 'max', bounds);
  return null;
}

function checkRules(value: CellValue, field: ImportField): Problem | null {
  const range = checkRange(value, field);
  if (range) return range;
  if (field.pattern) {
    // Global and sticky expressions remember where they stopped.
    field.pattern.lastIndex = 0;
    if (!field.pattern.test(String(value))) return problem(field, 'pattern');
  }
  if (field.type === 'select' && !field.options?.some((option) => option.value === value)) {
    return problem(field, 'option', { value: String(value) });
  }
  return null;
}

function evaluateCell(raw: CellValue, field: ImportField, format: FieldFormat) {
  const blank = isBlank(raw);
  const converted = blank ? null : convertValue(raw, field, format);
  if (converted === undefined) {
    return { value: raw, issue: problem(field, 'type', { value: String(raw) }) };
  }
  let value = converted;
  try {
    // Blank cells are not transformed: `String(null)` would turn them into text.
    if (field.transform && !blank) value = field.transform(converted);
  } catch {
    return { value, issue: problem(field, 'custom') };
  }
  if (isBlank(value)) {
    return { value: null, issue: field.required ? problem(field, 'required') : null };
  }
  return { value, issue: checkRules(value, field) };
}

function runValidate(value: CellValue, row: Record<string, CellValue>, field: ImportField) {
  try {
    const detail = field.validate?.(value, row);
    return detail ? problem(field, 'custom', { detail }) : null;
  } catch {
    return problem(field, 'custom');
  }
}

export function toRecord(fields: ImportField[], values: CellValue[]): Record<string, CellValue> {
  return Object.fromEntries(fields.map(({ key }, index) => [key, values[index] ?? null]));
}

export function evaluateRow(
  raw: CellValue[],
  fields: ImportField[],
  formats: FieldFormat[],
): RowState {
  const cells = fields.map((field, i) => evaluateCell(raw[i] ?? null, field, formats[i] ?? {}));
  const values = cells.map((cell) => cell.value);
  const basic = cells.map((cell) => cell.issue);
  const custom = fields.map((field, i) =>
    field.validate && !basic[i]
      ? runValidate(values[i] ?? null, toRecord(fields, values), field)
      : null,
  );
  return { values, basic, custom };
}
