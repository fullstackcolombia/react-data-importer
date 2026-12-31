/**
 * Dates written as text (RD-06), turned into `YYYY-MM-DD` with calendar checks and no time zone.
 * A trailing time of day is ignored. Two-digit years: 00–69 are 2000s, 70–99 are 1900s.
 */

export type DateOrder = 'dmy' | 'mdy' | 'ymd';

/** Used when every value of a column is ambiguous: day first, as in Colombia. */
export const DEFAULT_DATE_ORDER: DateOrder = 'dmy';

const DATE =
  /^(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4})(?:(?:T| +)\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?(?: ?[ap]\.? ?m\.?)?(?:Z|[+-]\d\d:?\d\d)?)?$/i;
const PIVOT_YEAR = 70;

const isLeap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

function daysIn(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function fullYear(text: string): number | null {
  if (text.length === 4) return Number(text) || null;
  if (text.length !== 2) return null;
  const short = Number(text);
  return short + (short < PIVOT_YEAR ? 2000 : 1900);
}

function iso(yearText: string, month: number, day: number): string | null {
  const year = fullYear(yearText);
  if (year === null || month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) {
    return null;
  }
  return [String(year).padStart(4, '0'), month, day]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

/**
 * @param order Order of the parts; a four-digit first part is always read as year first.
 * @param detected The order was detected, not chosen: a `ymd` column still accepts day first.
 */
export function parseDate(text: string, order: DateOrder, detected = false): string | null {
  const found = DATE.exec(text.trim());
  if (!found) return null;
  const [, first = '', , middle = '', last = ''] = found;
  if (first.length === 4) {
    return last.length <= 2 ? iso(first, Number(middle), Number(last)) : null;
  }
  if (order === 'ymd') {
    return detected && last.length === 4
      ? iso(last, Number(middle), Number(first))
      : iso(first, Number(middle), Number(last));
  }
  const [month, day] = order === 'mdy' ? [first, middle] : [middle, first];
  return iso(last, Number(month), Number(day));
}

/** The order that the text proves, when only one reading is possible. */
export function dateVote(text: string): DateOrder | null {
  const found = DATE.exec(text.trim());
  if (!found) return null;
  if (found[1]?.length === 4) return parseDate(text, 'ymd') === null ? null : 'ymd';
  const dmy = parseDate(text, 'dmy');
  const mdy = parseDate(text, 'mdy');
  if (dmy === null) return mdy === null ? null : 'mdy';
  return mdy === null ? 'dmy' : null;
}
