/** Builds the result handed to `onComplete` and places the issues it returns (RD-12). */
import type { CellIssue, ColumnMapping, ImportField, ImportResult } from '../core/types';
import type { ImportModel } from '../core/validate/model';
import type { ServerIssues } from './hooks/useReview';
import { fullRow } from './rows';
import type { Source, Selection } from './table';

export function buildImportResult<T>(
  model: ImportModel,
  server: ServerIssues,
  fields: ImportField[],
  source: Source,
  selection: Selection,
  mapping: ColumnMapping,
): ImportResult<T> {
  const result: ImportResult<T> = {
    rows: [],
    rowNumbers: [],
    skipped: [],
    file: {
      name: source.name,
      size: source.size,
      sheet: source.sheets[selection.sheet]?.name || null,
    },
    mapping,
  };
  for (const id of model.ids()) {
    const { row, values, issues } = fullRow(model, server, fields, id);
    if (issues.length) {
      result.skipped.push({ row, values, issues });
    } else {
      result.rows.push(values as T);
      result.rowNumbers.push(row);
    }
  }
  return result;
}

/** Issues of unknown rows or fields are kept apart so they are still shown. */
export function placeServerIssues(
  issues: CellIssue[],
  model: ImportModel,
  fields: ImportField[],
): ServerIssues {
  const idByRow = new Map(model.ids().map((id) => [model.rowNumber(id), id]));
  const keys = new Set(fields.map((field) => field.key));
  const placed: ServerIssues = { cells: new Map(), general: [] };
  for (const { row, key, message } of issues) {
    const id = idByRow.get(row);
    if (id === undefined || !keys.has(key)) {
      placed.general.push({ row, message });
      continue;
    }
    const cells = placed.cells.get(id) ?? new Map<string, string>();
    placed.cells.set(id, cells.set(key, message));
  }
  return placed;
}
