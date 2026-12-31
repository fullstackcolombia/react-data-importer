/** Mutable tables behind the validation model, filled in steps so long builds can yield. */
import { createVote, type FieldFormat } from '../convert/format';
import type { CellValue, ImportField } from '../types';
import { isBlank } from '../values';
import { evaluateRow, type Problem, type RowState } from './row';
import type { ModelOptions } from './types';
import { createUniqueIndex, type UniqueIndex } from './unique-index';

/** Rows processed between two chances to yield. */
const BATCH = 100;

export interface State {
  source: CellValue[][];
  fields: ImportField[];
  options: ModelOptions;
  /** Values typed by the user, by row id and field index, kept as written. */
  edits: Map<number, Map<number, CellValue>>;
  removed: Set<number>;
  formats: FieldFormat[];
  rows: Map<number, RowState>;
  /** One index per `unique` field, by field index. */
  uniques: Map<number, UniqueIndex>;
  errorRows: Set<number>;
}

export function rawRow(state: State, id: number): CellValue[] {
  const edits = state.edits.get(id);
  return state.fields.map((field, i) => {
    if (edits?.has(i)) return edits.get(i) as CellValue;
    const column = state.options.mapping[field.key];
    return column === null || column === undefined ? null : (state.source[id]?.[column] ?? null);
  });
}

export function problemAt(state: State, id: number, i: number): Problem | null {
  const row = state.rows.get(id);
  if (!row) return null;
  const basic = row.basic[i];
  if (basic) return basic;
  if (state.uniques.get(i)?.isRepeated(id)) {
    const field = state.fields[i] as ImportField;
    return { code: 'unique', params: { field: field.label, type: field.type ?? 'text' } };
  }
  return row.custom[i] ?? null;
}

export function flag(state: State, id: number): void {
  if (state.fields.some((_, i) => problemAt(state, id, i))) state.errorRows.add(id);
  else state.errorRows.delete(id);
}

/** Re-runs one row; returns every row whose issues may have changed. */
export function evaluate(state: State, id: number): Set<number> {
  const row = evaluateRow(rawRow(state, id), state.fields, state.formats);
  state.rows.set(id, row);
  const affected = new Set([id]);
  for (const [i, index] of state.uniques) {
    for (const other of index.set(id, row.values[i] ?? null)) affected.add(other);
  }
  return affected;
}

/** Ids of the rows that hold at least one value and were not removed. */
function liveIds(state: State): number[] {
  const ids: number[] = [];
  state.source.forEach((row, id) => {
    if (!state.removed.has(id) && row.some((cell) => !isBlank(cell))) ids.push(id);
  });
  return ids;
}

/** Detects formats and validates everything, yielding the fraction done between batches. */
export function* build(state: State): Generator<number, void> {
  const ids = liveIds(state);
  const votes = state.fields.map((field) => createVote(field, state.options));
  const total = state.source.length + ids.length * 2 || 1;
  // Formats come from the whole file, removed rows included: they describe how it was written,
  // and the mapping step can show them without knowing what was removed.
  for (let n = 0; n < state.source.length; n += 1) {
    state.fields.forEach((field, i) => {
      const column = state.options.mapping[field.key];
      if (column !== null && column !== undefined) votes[i]?.add(state.source[n]?.[column]);
    });
    if (n % BATCH === 0) yield n / total;
  }
  state.formats = votes.map((vote) => vote.result());
  state.rows = new Map();
  state.errorRows = new Set();
  state.uniques = new Map(
    state.fields.flatMap((field, i) => (field.unique ? [[i, createUniqueIndex()] as const] : [])),
  );
  for (let n = 0; n < ids.length; n += 1) {
    evaluate(state, ids[n] as number);
    if (n % BATCH === 0) yield (state.source.length + n) / total;
  }
  // Repetitions are only known once every row is in.
  for (let n = 0; n < ids.length; n += 1) {
    flag(state, ids[n] as number);
    if (n % BATCH === 0) yield (state.source.length + ids.length + n) / total;
  }
}
