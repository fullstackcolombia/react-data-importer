/** Small helpers over cell values shared by matching, conversion and CSV output. */
import type { CellValue } from './types';

/** `null`, `''` and text made only of white space. */
export const isBlank = (value: CellValue | undefined): boolean =>
  value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

/** Lower case without accents and with single spaces; punctuation is kept. */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Plain digits, never scientific notation, so identifiers stay readable. */
export function numberToText(value: number): string {
  const text = String(value);
  if (!text.includes('e')) return text;
  return value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 });
}

export const cellText = (value: CellValue): string =>
  value === null ? '' : typeof value === 'number' ? numberToText(value) : String(value);
