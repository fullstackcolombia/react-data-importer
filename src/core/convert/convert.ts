/** Converts one non-blank value to the type of its field (RD-06). */
import type { CellValue, ImportField } from '../types';
import { cellText, fold } from '../values';
import { DEFAULT_DATE_ORDER, parseDate } from './date';
import type { FieldFormat } from './format';
import { DEFAULT_NUMBER_FORMAT, parseNumber } from './number';

/** `undefined` marks a value that is not of the field's type. */
export type Converted = CellValue | undefined;

const TRUE_WORDS = new Set(['si', 'yes', 'true', 'verdadero', '1', 'x']);
const FALSE_WORDS = new Set(['no', 'false', 'falso', '0']);
/** Linear: each part excludes the separator that follows it. */
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const MAX_EMAIL = 254;

function toNumber(value: CellValue, format: FieldFormat, integer: boolean): Converted {
  let number: number | null = null;
  if (typeof value === 'number') number = Number.isFinite(value) ? value : null;
  else if (typeof value === 'string') {
    number = parseNumber(value, format.numberFormat ?? DEFAULT_NUMBER_FORMAT);
  }
  if (number === null || (integer && !Number.isSafeInteger(number))) return undefined;
  return number;
}

function toBoolean(value: CellValue): Converted {
  if (typeof value === 'boolean') return value;
  const word = fold(cellText(value));
  if (TRUE_WORDS.has(word)) return true;
  return FALSE_WORDS.has(word) ? false : undefined;
}

/** Unknown choices are kept as text; the `option` rule reports them. */
function toOption(text: string, options: NonNullable<ImportField['options']>): string {
  const exact = options.find((option) => option.value === text);
  if (exact) return exact.value;
  const wanted = fold(text);
  const found = options.find(
    (option) => fold(option.value) === wanted || fold(option.label) === wanted,
  );
  return found?.value ?? text;
}

export function convertValue(value: CellValue, field: ImportField, format: FieldFormat): Converted {
  const text = cellText(value).trim();
  switch (field.type ?? 'text') {
    case 'number':
      return toNumber(value, format, false);
    case 'integer':
      return toNumber(value, format, true);
    case 'boolean':
      return toBoolean(value);
    case 'date':
      if (typeof value !== 'string') return undefined;
      return parseDate(text, format.dateFormat ?? DEFAULT_DATE_ORDER, format.detected) ?? undefined;
    case 'email':
      return text.length <= MAX_EMAIL && EMAIL.test(text) ? text : undefined;
    case 'select':
      return toOption(text, field.options ?? []);
    default:
      return text;
  }
}
