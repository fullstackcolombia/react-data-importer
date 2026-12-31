/** How a converted value is written on screen (RD-10, RD-11). */
import type { CellValue, ImportField } from '../core/types';
import { cellText } from '../core/values';
import type { Labels } from './labels';

export type Locale = 'en' | 'es';

export function displayValue(
  value: CellValue,
  field: ImportField,
  labels: Labels,
  locale: Locale,
): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? labels.yes : labels.no;
  // Without grouping, so the decimal separator cannot be mistaken for a thousands one.
  if (typeof value === 'number') {
    return value.toLocaleString(locale, { useGrouping: false, maximumFractionDigits: 10 });
  }
  if (field.type === 'select') {
    return field.options?.find((option) => option.value === value)?.label ?? value;
  }
  return cellText(value);
}

/** `2026-04-03` as `3 abr 2026`, never shifted by the time zone. */
export function longDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}
