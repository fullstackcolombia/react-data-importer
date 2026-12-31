/** "3 valid rows, 1 with errors" (RD-11). */
import type { Locale } from './display';
import { fill, plural, type Labels } from './labels';

export const countsText = (labels: Labels, locale: Locale, valid: number, errors: number) =>
  fill(labels.counts, {
    valid: plural(labels, locale, 'validRows', valid),
    errors: plural(labels, locale, 'errorRows', errors),
  });
