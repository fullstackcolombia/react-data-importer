/**
 * Relates fields to columns (RD-05). Exact matches by key, label or alias always beat
 * approximate ones, whatever the order of the fields, and a column is used only once.
 */
import type { ColumnMapping, ImportField } from '../types';
import { normalizeName, similarity } from './names';

interface Candidate {
  field: number;
  column: number;
  score: number;
}

/** Above any approximate score; key beats label, which beats an alias. */
const EXACT = { key: 4, label: 3, alias: 2 };

const compact = (name: string) => name.replaceAll(' ', '');

function scoreField(field: ImportField, headers: string[], index: number): Candidate[] {
  const names = [
    { name: normalizeName(field.key), exact: EXACT.key },
    { name: normalizeName(field.label), exact: EXACT.label },
    ...(field.aliases ?? []).map((alias) => ({ name: normalizeName(alias), exact: EXACT.alias })),
  ].filter(({ name }) => name !== '');

  return headers.flatMap((header, column) => {
    if (header === '') return [];
    const score = Math.max(
      0,
      ...names.map(({ name, exact }) =>
        compact(name) === compact(header) ? exact : similarity(name, header),
      ),
    );
    return score > 0 ? [{ field: index, column, score }] : [];
  });
}

/**
 * @param headers Header texts, in column order; empty and repeated ones are allowed.
 * @returns A column index, or `null`, for every field key.
 */
export function suggestMapping(headers: string[], fields: ImportField[]): ColumnMapping {
  const normalized = Array.from(headers, (header) => normalizeName(String(header ?? '')));
  const perField = fields.map((field, index) => scoreField(field, normalized, index));
  const options = perField.map((candidates) => candidates.length);
  const ranked = perField.flat().sort(
    (a, b) =>
      b.score - a.score ||
      // The field with fewer alternatives chooses first.
      (options[a.field] as number) - (options[b.field] as number) ||
      a.field - b.field ||
      a.column - b.column,
  );

  const mapping: ColumnMapping = Object.fromEntries(fields.map(({ key }) => [key, null]));
  const used = new Set<number>();
  for (const { field, column } of ranked) {
    const { key } = fields[field] as ImportField;
    if (mapping[key] !== null || used.has(column)) continue;
    mapping[key] = column;
    used.add(column);
  }
  return mapping;
}
