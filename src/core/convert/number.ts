/**
 * Numbers written by people (RD-06): currency symbols, any space, a sign or parentheses and
 * `%`. Grouping must be in threes; anything else is rejected rather than guessed.
 */

export type DecimalSeparator = 'dot' | 'comma';

/** Used when every value of a column is ambiguous: the Colombian `1.234,56`. */
export const DEFAULT_NUMBER_FORMAT: DecimalSeparator = 'comma';

const CURRENCY = /^(?:(?:us|col)?\$|cop|usd|eur|€|£|¥)|(?:\$|cop|usd|eur|€|£|¥)$/i;
/** The first group of a grouped number cannot start with zero, so `0.123` has no groups. */
const PATTERNS = {
  dot: /^(?:(?:[1-9]\d{0,2}(?:([, ])\d{3})(?:\1\d{3})*|\d+)(?:\.\d+)?|\.\d+)$/,
  comma: /^(?:(?:[1-9]\d{0,2}(?:([. ])\d{3})(?:\1\d{3})*|\d+)(?:,\d+)?|,\d+)$/,
};

/** Removes the decorations around the digits. */
function strip(text: string) {
  let body = text.replace(/\s+/g, ' ').trim();
  let negative = false;
  let percent = false;
  // Sign, currency and percent may be nested in any order, e.g. `-$ 5` or `($ 5)`.
  for (let previous = ''; previous !== body;) {
    previous = body;
    if (body.startsWith('(') && body.endsWith(')') && !negative) {
      negative = true;
      body = body.slice(1, -1);
    } else if (/^[-−]|[-−]$/.test(body) && !negative) {
      negative = true;
      body = body.replace(/^[-−]|[-−]$/, '');
    } else if (body.startsWith('+')) {
      body = body.slice(1);
    } else if (body.endsWith('%') && !percent) {
      percent = true;
      body = body.slice(0, -1);
    } else {
      body = body.replace(CURRENCY, '');
    }
    body = body.trim();
  }
  return { body, negative, percent };
}

/**
 * @returns The number, or `null` if the text is not one. `%` divides by 100, as a percentage
 *   cell of a spreadsheet does.
 */
export function parseNumber(text: string, format: DecimalSeparator): number | null {
  if (text.length > 64) return null;
  const { body, negative, percent } = strip(text);
  if (!PATTERNS[format].test(body)) return null;
  const plain =
    format === 'dot' ? body.replace(/[, ]/g, '') : body.replace(/[. ]/g, '').replace(',', '.');
  const value = Number(plain) / (percent ? 100 : 1);
  if (!Number.isFinite(value)) return null;
  return negative && value !== 0 ? -value : value;
}

/** The only format able to read the text, when there is exactly one. */
export function numberVote(text: string): DecimalSeparator | null {
  const dot = parseNumber(text, 'dot');
  const comma = parseNumber(text, 'comma');
  if (dot === null) return comma === null ? null : 'comma';
  return comma === null ? 'dot' : null;
}
