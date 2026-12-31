/** Guesses the delimiter of a text file from its first lines (RD-02). */

const CANDIDATES = [',', ';', '\t', '|'] as const;
const SAMPLE_LINES = 20;

/** Occurrences of each candidate per non-blank line, ignoring quoted text. */
function countPerLine(sample: string): number[][] {
  const lines: number[][] = [];
  let counts = CANDIDATES.map(() => 0);
  let quoted = false;
  let previous = '\n';
  let blank = true;
  for (let i = 0; i < sample.length && lines.length < SAMPLE_LINES; i += 1) {
    const char = sample[i] as string;
    if (quoted) {
      if (char === '"' && sample[i + 1] === '"') i += 1;
      else if (char === '"') quoted = false;
    } else if (char === '\n' || char === '\r') {
      if (!blank) lines.push(counts);
      counts = CANDIDATES.map(() => 0);
      blank = true;
    } else {
      // A quote only opens a quoted value at the start of a field.
      const startsField = previous === '\n' || previous === '\r' || isCandidate(previous);
      if (char === '"' && startsField) quoted = true;
      const found = CANDIDATES.indexOf(char as (typeof CANDIDATES)[number]);
      if (found >= 0) counts[found] = (counts[found] as number) + 1;
      blank = false;
    }
    previous = char;
  }
  if (!blank && lines.length < SAMPLE_LINES) lines.push(counts);
  return lines;
}

const isCandidate = (char: string) => (CANDIDATES as readonly string[]).includes(char);

/** Higher is better: lines agreeing on one count, then presence in the first line, then count. */
function score(lines: number[][], candidate: number): number {
  const frequency = new Map<number, number>();
  for (const line of lines) {
    const count = line[candidate] as number;
    if (count > 0) frequency.set(count, (frequency.get(count) ?? 0) + 1);
  }
  let best = 0;
  for (const [count, times] of frequency) {
    const inFirst = lines[0]?.[candidate] === count ? 1 : 0;
    best = Math.max(best, times * 100_000 + inFirst * 50_000 + Math.min(count, 49_999));
  }
  return best;
}

export function detectDelimiter(sample: string): string {
  const lines = countPerLine(sample);
  let delimiter: string = CANDIDATES[0];
  let best = 0;
  CANDIDATES.forEach((candidate, index) => {
    const value = score(lines, index);
    if (value > best) {
      best = value;
      delimiter = candidate;
    }
  });
  return delimiter;
}
