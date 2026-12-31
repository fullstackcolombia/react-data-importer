/**
 * Roving focus of the table (RD-13). The active cell follows the focus and is remembered by row
 * id, so filtering or deleting other rows does not move it.
 */
import { useCallback, useState, type RefObject } from 'react';
import { useBrowserLayoutEffect } from './useBrowserLayoutEffect';
import type { Position } from '../gridKeys';
import { revealRow } from '../virtual';

/** Columns before the fields: selection and row number. */
export const LEAD_COLUMNS = 2;

export function useGridCursor(
  view: number[],
  box: RefObject<HTMLDivElement | null>,
  rowHeight: number,
) {
  const [active, setActive] = useState<{ id: number; col: number } | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const found = active ? view.indexOf(active.id) : -1;
  const position: Position = { row: Math.max(0, found), col: active?.col ?? LEAD_COLUMNS };

  useBrowserLayoutEffect(() => {
    if (focusRequest === 0) return;
    box.current?.querySelector<HTMLElement>('.rdi-cell[tabindex="0"]')?.focus();
  }, [focusRequest, box]);

  const activate = useCallback((id: number, col: number) => {
    setActive((previous) => (previous?.id === id && previous.col === col ? previous : { id, col }));
  }, []);

  /** Activates a cell, brings its row into view and focuses it. */
  const focusCell = (id: number, row: number, col: number, count = view.length) => {
    activate(id, col);
    if (box.current) revealRow(box.current, rowHeight, count, row);
    setFocusRequest((value) => value + 1);
  };

  return {
    position,
    activeId: view[position.row],
    activate,
    focusCell,
    moveTo({ row, col }: Position) {
      const id = view[row];
      if (id !== undefined) focusCell(id, row, col);
    },
    refocus: () => setFocusRequest((value) => value + 1),
  };
}

export type GridCursor = ReturnType<typeof useGridCursor>;
