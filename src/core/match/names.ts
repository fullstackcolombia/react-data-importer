/** Comparison of header names with field names (RD-05). */
import { fold } from '../values';

/** `correoElectrónico`, `correo_electronico` and `Correo Electrónico:` become the same words. */
export function normalizeName(value: string): string {
  const spaced = value
    .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2');
  return fold(spaced)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Edits, counting a swap of neighbours as one. */
function distance(a: string, b: string): number {
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, (before[j - 2] as number) + 1);
      }
      current[j] = best;
    }
    before = previous;
    previous = current;
  }
  return previous[b.length] as number;
}

/** Shorter words are too easy to confuse (`city`, `code`, `name`). */
const MIN_APPROXIMATE = 5;
const MIN_SIMILARITY = 0.8;
/** Longer names are never typos of each other worth the quadratic cost. */
const MAX_APPROXIMATE = 80;

const sortedWords = (name: string) => name.split(' ').sort().join(' ');

/**
 * @param a A normalised name; so is `b`.
 * @returns A score from 0.8 to 1 for names that are probably the same, else 0.
 */
export function similarity(a: string, b: string): number {
  if (sortedWords(a) === sortedWords(b)) return 1;
  const left = a.replaceAll(' ', '');
  const right = b.replaceAll(' ', '');
  const shortest = Math.min(left.length, right.length);
  const longest = Math.max(left.length, right.length);
  if (shortest < MIN_APPROXIMATE || longest > MAX_APPROXIMATE) return 0;
  // Numbered columns ("address 1", "address 2") are different things.
  if (left.replace(/\D/g, '') !== right.replace(/\D/g, '')) return 0;
  const score = 1 - distance(left, right) / longest;
  return score >= MIN_SIMILARITY ? score : 0;
}
