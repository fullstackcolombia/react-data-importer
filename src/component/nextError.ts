/** The next cell with an issue after the active one, wrapping around (RD-11). */
import type { ImportField } from '../core/types';
import type { ImportModel } from '../core/validate/model';
import type { Position } from './gridKeys';
import { LEAD_COLUMNS } from './hooks/useGridCursor';
import type { ServerIssues } from './hooks/useReview';
import { hasIssue, issueOf } from './rows';

export function nextError(
  model: ImportModel,
  server: ServerIssues,
  fields: ImportField[],
  view: number[],
  from: Position,
): Position | null {
  // One extra step comes back to the cells before the active one in its own row.
  for (let step = 0; step <= view.length; step += 1) {
    const row = (from.row + step) % view.length;
    const id = view[row];
    if (id === undefined || !hasIssue(model, server, id)) continue;
    const first = step === 0 ? Math.max(0, from.col - LEAD_COLUMNS + 1) : 0;
    for (let i = first; i < fields.length; i += 1) {
      if (issueOf(model, server, id, fields[i]!.key)) return { row, col: i + LEAD_COLUMNS };
    }
  }
  return null;
}
