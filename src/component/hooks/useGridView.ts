/**
 * Which rows the table shows and which are selected (RD-11). With the error filter on, a row
 * the user is correcting stays until the filter is toggled again.
 */
import { useMemo, useState } from 'react';
import type { ImportModel } from '../../core/validate/model';
import { hasIssue } from '../rows';
import type { ServerIssues } from './useReview';

export function useGridView(model: ImportModel, server: ServerIssues, version: number) {
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [kept, setKept] = useState<ReadonlySet<number>>(new Set());
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());

  const view = useMemo(() => {
    const ids = model.ids();
    if (!errorsOnly) return ids;
    return ids.filter((id) => kept.has(id) || hasIssue(model, server, id));
    // `version` stands for the content of the mutable model.
  }, [model, server, version, errorsOnly, kept]); // eslint-disable-line react-hooks/exhaustive-deps

  const allSelected = useMemo(
    () => view.length > 0 && view.every((id) => selected.has(id)),
    [view, selected],
  );

  return {
    view,
    allSelected,
    errorsOnly,
    selected,
    toggleErrorsOnly() {
      setErrorsOnly((value) => !value);
      setKept(new Set());
      setSelected(new Set());
    },
    keep(id: number) {
      if (errorsOnly) setKept((previous) => new Set(previous).add(id));
    },
    toggle(id: number) {
      setSelected((previous) => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    toggleAll() {
      setSelected((previous) => (view.every((id) => previous.has(id)) ? new Set() : new Set(view)));
    },
    clearSelection: () => setSelected(new Set()),
  };
}

export type GridView = ReturnType<typeof useGridView>;
