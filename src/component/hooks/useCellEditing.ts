/**
 * The cell being edited (RD-11). The draft lives here, not in the DOM, so scrolling the cell
 * out of the virtual window cannot lose it.
 */
import { useMemo, useRef, useState } from 'react';
import { useLatest } from './useLatest';

export interface Edit {
  id: number;
  key: string;
  initial: string;
  draft: string;
}

export interface EditorActions {
  start(id: number, key: string, initial: string): void;
  change(draft: string): void;
  commit(): void;
  cancel(): void;
}

export function useCellEditing(save: (id: number, key: string, value: string) => void) {
  const [edit, setEdit] = useState<Edit | null>(null);
  /** Current at once: a blur can follow Escape before the next render. */
  const current = useRef<Edit | null>(null);
  const latestSave = useLatest(save);

  /** Never replaced, so memoised rows do not render again because of it. */
  const actions = useMemo<EditorActions>(() => {
    const set = (next: Edit | null) => {
      current.current = next;
      setEdit(next);
    };
    return {
      start: (id, key, initial) => set({ id, key, initial, draft: initial }),
      change(draft) {
        if (current.current) set({ ...current.current, draft });
      },
      commit() {
        const done = current.current;
        if (!done) return;
        set(null);
        if (done.draft !== done.initial) latestSave.current(done.id, done.key, done.draft);
      },
      cancel: () => set(null),
    };
  }, [latestSave]);

  return { edit, actions };
}

export type CellEditing = ReturnType<typeof useCellEditing>;
