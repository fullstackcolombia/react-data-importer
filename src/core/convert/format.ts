/**
 * Chooses the number or date format of one column from its values (RD-06). A column without a
 * value that proves the format is flagged `ambiguous`, so the interface can ask.
 */
import type { CellValue, DateFormat, ImportField, NumberFormat } from '../types';
import { dateVote, DEFAULT_DATE_ORDER, parseDate, type DateOrder } from './date';
import { DEFAULT_NUMBER_FORMAT, numberVote, parseNumber, type DecimalSeparator } from './number';

export interface FieldFormat {
  numberFormat?: DecimalSeparator;
  dateFormat?: DateOrder;
  /** The date order was detected rather than chosen. */
  detected?: boolean;
  /** Some value reads differently in another format and nothing settles which. */
  ambiguous?: true;
}

export interface FormatOptions {
  numberFormat?: NumberFormat;
  dateFormat?: DateFormat;
}

export interface Vote {
  add(value: CellValue | undefined): void;
  result(): FieldFormat;
  /** The first value found that reads differently in another format. */
  doubt(): string | undefined;
}

/** Whether the two candidate formats read the text as two different values. */
export function isAmbiguous(text: string, type: ImportField['type']): boolean {
  if (type === 'date') {
    const dmy = parseDate(text, 'dmy');
    return dmy !== null && parseDate(text, 'mdy') !== null && dmy !== parseDate(text, 'mdy');
  }
  const dot = parseNumber(text, 'dot');
  const comma = parseNumber(text, 'comma');
  return dot !== null && comma !== null && dot !== comma;
}

interface Tally {
  votes: Record<string, number>;
  /** Separators (`,` or `.`) seen in ambiguous numbers. */
  separators: Set<string>;
  ambiguous: boolean;
  doubt?: string;
}

function numberResult({ votes, separators, ambiguous }: Tally): FieldFormat {
  const dot = votes.dot ?? 0;
  const comma = votes.comma ?? 0;
  if (dot !== comma) return { numberFormat: dot > comma ? 'dot' : 'comma' };
  if (dot === 0 && !ambiguous) return { numberFormat: DEFAULT_NUMBER_FORMAT };
  // With a single separator, `1,234` and `5,678` are thousands far more often than decimals.
  let numberFormat: DecimalSeparator = DEFAULT_NUMBER_FORMAT;
  if (dot === 0 && separators.size === 1) numberFormat = separators.has(',') ? 'dot' : 'comma';
  return { numberFormat, ambiguous: true };
}

function dateResult({ votes, ambiguous }: Tally): FieldFormat {
  const dmy = votes.dmy ?? 0;
  const mdy = votes.mdy ?? 0;
  let dateFormat: DateOrder = dmy > mdy ? 'dmy' : mdy > dmy ? 'mdy' : DEFAULT_DATE_ORDER;
  if (dmy === 0 && mdy === 0 && votes.ymd && !ambiguous) dateFormat = 'ymd';
  const unsettled = dmy === mdy && (dmy > 0 || ambiguous);
  return { dateFormat, detected: true, ...(unsettled && { ambiguous: true as const }) };
}

/** @returns A collector for the values of `field`; values that prove nothing do not count. */
export function createVote(field: ImportField, options: FormatOptions): Vote {
  const tally: Tally = { votes: {}, separators: new Set(), ambiguous: false };
  const isNumber = field.type === 'number' || field.type === 'integer';
  const chosen = isNumber ? options.numberFormat : options.dateFormat;
  const voting = (isNumber || field.type === 'date') && (chosen ?? 'auto') === 'auto';

  return {
    doubt: () => tally.doubt,
    add(value) {
      if (!voting || typeof value !== 'string') return;
      const vote = isNumber ? numberVote(value) : dateVote(value);
      if (vote) {
        tally.votes[vote] = (tally.votes[vote] ?? 0) + 1;
      } else if (isAmbiguous(value, field.type)) {
        tally.ambiguous = true;
        tally.doubt ??= value;
        if (isNumber) tally.separators.add(value.includes(',') ? ',' : '.');
      }
    },
    result() {
      if (isNumber) {
        return voting ? numberResult(tally) : { numberFormat: chosen as DecimalSeparator };
      }
      if (field.type !== 'date') return {};
      return voting ? dateResult(tally) : { dateFormat: chosen as DateOrder };
    },
  };
}
