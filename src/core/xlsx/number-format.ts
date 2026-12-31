/**
 * Tells from a number format how a numeric cell is meant to be read (RD-03): a date, a time, a
 * code padded with zeros, or a plain number. Durations such as `[h]:mm` stay numbers.
 */

export type NumberKind =
  { type: 'number' } | { type: 'date' | 'datetime' | 'time' } | { type: 'zeros'; width: number };

const NUMBER: NumberKind = { type: 'number' };
const DATE: NumberKind = { type: 'date' };
const TIME: NumberKind = { type: 'time' };

/** Ids that have no `formatCode` in the file. 27–36 and 50–58 are East Asian dates. */
function builtIn(id: number): NumberKind {
  if ((id >= 14 && id <= 17) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return DATE;
  if ((id >= 18 && id <= 21) || id === 45 || id === 47) return TIME;
  return id === 22 ? { type: 'datetime' } : NUMBER;
}

/** Removes everything that is shown literally and keeps the first section. */
function tokens(code: string): string {
  const literalFree = code.replace(/"[^"]*"|\\.|[_*]./g, '');
  return (literalFree.split(';')[0] as string).toLowerCase();
}

function fromCode(code: string): NumberKind {
  const section = tokens(code);
  // Elapsed hours, minutes or seconds.
  if (/\[(h+|m+|s+)\]/.test(section)) return NUMBER;
  // Colours, conditions and locale tags such as [Red] or [$-409].
  const bare = section.replace(/\[[^\]]*\]/g, '').trim();
  if (/^0{2,}$/.test(bare)) return { type: 'zeros', width: bare.length };
  if (bare === 'general') return NUMBER;
  const hasTime = /[hs]/.test(bare);
  const hasDate = /[yd]/.test(bare) || (!hasTime && bare.includes('m'));
  if (hasDate) return hasTime ? { type: 'datetime' } : DATE;
  return hasTime ? TIME : NUMBER;
}

/** @param code The custom `formatCode`, when the workbook declares one for `id`. */
export function classifyFormat(id: number, code?: string): NumberKind {
  return code === undefined ? builtIn(id) : fromCode(code);
}
