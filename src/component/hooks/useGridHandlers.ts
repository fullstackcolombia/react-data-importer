/**
 * Keyboard, focus and row actions of the table (RD-11, RD-13). Every action starts from the
 * cell the event comes from, never from a remembered position that could be stale.
 */
import { useState, type FocusEvent, type KeyboardEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { ImportField } from '../../core/types';
import type { ImportModel } from '../../core/validate/model';
import { cellOf } from '../gridDom';
import { movePosition } from '../gridKeys';
import { issueOf } from '../rows';
import { editorValue, type RowActions } from '../ui/GridRow';
import { viewportOf } from '../virtual';
import type { CellEditing } from './useCellEditing';
import { LEAD_COLUMNS, type GridCursor } from './useGridCursor';
import type { GridView } from './useGridView';
import { useLatest } from './useLatest';
import type { ServerIssues } from './useReview';

export interface GridHandlerProps {
  model: ImportModel;
  server: ServerIssues;
  fields: ImportField[];
  readOnly: boolean;
  grid: GridView;
  editing: CellEditing;
  cursor: GridCursor;
  box: RefObject<HTMLDivElement | null>;
  rowHeight: number;
}

export function useGridHandlers(props: GridHandlerProps) {
  const latest = useLatest(props);
  const editor = props.editing.actions;
  const cursorActivate = props.cursor.activate;

  const startEdit = (id: number, col: number) => {
    const { model, server, fields, readOnly } = latest.current;
    const field = fields[col - LEAD_COLUMNS];
    if (!field || readOnly) return;
    const value = model.getRow(id).values[field.key] ?? null;
    const raw = model.getRaw(id)[field.key] ?? null;
    const bad = issueOf(model, server, id, field.key) !== undefined;
    cursorActivate(id, col);
    editor.start(id, field.key, editorValue(value, raw, field, bad));
  };
  const edit = useLatest(startEdit);

  /** Built once, so memoised rows do not render again because of it. */
  const [actions] = useState<RowActions>(() => ({
    select: (id) => latest.current.grid.toggle(id),
    activate: (id, col) => {
      const { grid, cursor } = latest.current;
      cursor.focusCell(id, grid.view.indexOf(id), col);
    },
    edit: (id, col) => edit.current(id, col),
    editor: latest.current.editing.actions,
  }));

  /** Tab leaves the table from the cell, which has to be back before the browser moves on. */
  const leaveEditor = (cell: Element | null) => {
    flushSync(editor.commit);
    (cell as HTMLElement | null)?.focus();
  };

  const whileEditing = (event: KeyboardEvent) => {
    if (event.key === 'Tab') return leaveEditor((event.target as Element).closest('.rdi-cell'));
    if (event.key === 'Escape') editor.cancel();
    else if (event.key === 'Enter') editor.commit();
    else return;
    event.preventDefault();
    event.stopPropagation();
    props.cursor.refocus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.target as Element).classList.contains('rdi-editor')) return whileEditing(event);
    const at = cellOf(event.target);
    if (!at) return;
    // Checkboxes handle their own activation keys.
    const onInput = (event.target as Element).tagName === 'INPUT';
    if (onInput && (event.key === ' ' || event.key === 'Enter')) return;
    const { grid, cursor, box, rowHeight, fields } = props;
    const row = grid.view.indexOf(at.id);
    const height = box.current ? viewportOf(box.current, rowHeight) : 0;
    const next = movePosition(
      event.key,
      event.ctrlKey || event.metaKey,
      { row, col: at.col },
      {
        rows: grid.view.length,
        cols: fields.length + LEAD_COLUMNS,
        page: Math.max(1, Math.floor(height / rowHeight) - 1),
      },
    );
    if (next) cursor.moveTo(next);
    else if (event.key === 'Enter' || event.key === 'F2') startEdit(at.id, at.col);
    else if (event.key === ' ' && at.col === 0) grid.toggle(at.id);
    else return;
    event.preventDefault();
  };

  /** The active cell follows the focus, however it got there. */
  const onFocus = (event: FocusEvent) => {
    const at = cellOf(event.target);
    if (at) cursorActivate(at.id, at.col);
  };

  return { actions, onKeyDown, onFocus };
}
