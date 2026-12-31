/**
 * Incremental validation model for the interface (RD-07). Rows are identified by their index in
 * the data given; editing revalidates that row and the rows sharing a unique value with it.
 */
import type { Task } from '../task';
import type { CellIssue, CellValue, ImportField } from '../types';
import { defaultMessage } from './messages';
import { toRecord } from './row';
import { build, evaluate, flag, problemAt, rawRow, type State } from './state';
import type { ColumnFormats, ModelOptions, ValidatedRow, ValidationResult } from './types';

export type ModelChanges = Partial<Pick<ModelOptions, 'mapping' | 'numberFormat' | 'dateFormat'>>;

export interface ImportModel {
  /** Ids of the rows present, in order. */
  ids(): number[];
  /** Number of rows present, without copying their ids. */
  size(): number;
  rowNumber(id: number): number;
  getRow(id: number): ValidatedRow;
  /** Values as they are in the file or as the user typed them. */
  getRaw(id: number): Record<string, CellValue>;
  getIssue(id: number, key: string): CellIssue | undefined;
  /** Ids of the rows with at least one issue; do not modify, and read it again after `configure`. */
  errorRows(): ReadonlySet<number>;
  /** @returns Ids of the rows whose values or issues may have changed. */
  setCell(id: number, key: string, value: CellValue): number[];
  /** @returns Ids of the remaining rows whose issues changed. */
  removeRows(ids: Iterable<number>): number[];
  /**
   * Detects and validates again; edits of fields whose column changed are dropped. Do not edit
   * while it runs: the previous tables are replaced when it ends.
   */
  configure(changes: ModelChanges, task: Task): Promise<void>;
  formats(): ColumnFormats;
  result(): ValidationResult;
}

function issueAt(state: State, id: number, i: number): CellIssue | undefined {
  const problem = problemAt(state, id, i);
  if (!problem) return undefined;
  const { code, params } = problem;
  const message = (state.options.messages ?? defaultMessage)(code, params);
  const row = id + (state.options.firstRowNumber ?? 2);
  return { row, key: (state.fields[i] as ImportField).key, code, message, params };
}

function validatedRow(state: State, id: number): ValidatedRow {
  return {
    row: id + (state.options.firstRowNumber ?? 2),
    values: toRecord(state.fields, state.rows.get(id)?.values ?? []),
    issues: state.fields.flatMap((_, i) => issueAt(state, id, i) ?? []),
  };
}

function formatsOf(state: State): ColumnFormats {
  const formats: ColumnFormats = {};
  state.fields.forEach((field, i) => {
    const { numberFormat, dateFormat, ambiguous } = state.formats[i] ?? {};
    const flag = ambiguous && { ambiguous };
    if (numberFormat) formats[field.key] = { numberFormat, ...flag };
    else if (dateFormat) formats[field.key] = { dateFormat, ...flag };
  });
  return formats;
}

async function run(state: State, task: Task): Promise<void> {
  for (const fraction of build(state)) {
    task.report(fraction);
    await task.checkpoint();
  }
  task.report(1);
}

function createState(source: CellValue[][], fields: ImportField[], options: ModelOptions): State {
  return {
    source,
    fields,
    options,
    edits: new Map(),
    removed: new Set(),
    formats: [],
    rows: new Map(),
    uniques: new Map(),
    errorRows: new Set(),
  };
}

function modelOf(initial: State): ImportModel {
  let state = initial;
  const indexOf = (key: string) => state.fields.findIndex((field) => field.key === key);

  return {
    ids: () => [...state.rows.keys()],
    size: () => state.rows.size,
    rowNumber: (id) => id + (state.options.firstRowNumber ?? 2),
    getRow: (id) => validatedRow(state, id),
    getRaw: (id) => toRecord(state.fields, rawRow(state, id)),
    getIssue: (id, key) => issueAt(state, id, indexOf(key)),
    errorRows: () => state.errorRows,
    setCell(id, key, value) {
      const i = indexOf(key);
      if (i < 0 || !state.rows.has(id)) return [];
      const edits = state.edits.get(id) ?? new Map<number, CellValue>();
      state.edits.set(id, edits.set(i, value));
      const affected = evaluate(state, id);
      affected.forEach((other) => flag(state, other));
      return [...affected];
    },
    removeRows(ids) {
      const affected = new Set<number>();
      for (const id of ids) {
        if (!state.rows.delete(id)) continue;
        state.removed.add(id);
        state.errorRows.delete(id);
        for (const index of state.uniques.values()) {
          index.set(id, null).forEach((other) => affected.add(other));
        }
      }
      const remaining = [...affected].filter((id) => state.rows.has(id));
      remaining.forEach((id) => flag(state, id));
      return remaining;
    },
    async configure(changes, task) {
      const options = { ...state.options, ...changes };
      const moved = state.fields.map(
        ({ key }) => options.mapping[key] !== state.options.mapping[key],
      );
      const edits = new Map(
        [...state.edits].map(([id, cells]) => [id, new Map([...cells].filter(([i]) => !moved[i]))]),
      );
      // Built aside, so an aborted run leaves the model as it was.
      const next = { ...state, options, edits };
      await run(next, task);
      state = next;
    },
    formats: () => formatsOf(state),
    result: () => resultOf(state),
  };
}

function resultOf(state: State): ValidationResult {
  const rows = [...state.rows.keys()].map((id) => validatedRow(state, id));
  return { rows, issues: rows.flatMap((row) => row.issues), formats: formatsOf(state) };
}

/** Builds the model in slices, reporting progress through `task`. */
export async function createImportModel(
  rows: CellValue[][],
  fields: ImportField[],
  options: ModelOptions,
  task: Task,
): Promise<ImportModel> {
  const state = createState(rows, fields, options);
  await run(state, task);
  return modelOf(state);
}

/** Same work as {@link createImportModel} in one synchronous pass. */
export function buildResult(
  rows: CellValue[][],
  fields: ImportField[],
  options: ModelOptions,
): ValidationResult {
  const state = createState(rows, fields, options);
  const steps = build(state);
  while (!steps.next().done);
  return resultOf(state);
}
