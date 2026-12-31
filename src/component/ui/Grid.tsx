/** Virtualised ARIA grid with a fixed header (RD-11, RD-13). */
import type { CSSProperties } from 'react';
import type { Locale } from '../display';
import { LEAD_COLUMNS } from '../hooks/useGridCursor';
import { useGridHandlers, type GridHandlerProps } from '../hooks/useGridHandlers';
import { useScrollWindow } from '../hooks/useScrollWindow';
import type { Labels } from '../labels';
import { GridRow } from './GridRow';

export interface GridProps extends GridHandlerProps {
  labels: Labels;
  locale: Locale;
  version: number;
}

export function Grid(props: GridProps) {
  const { model, server, fields, labels, grid, editing, cursor, box, rowHeight } = props;
  const { view } = grid;
  const { window: rows, onScroll } = useScrollWindow(box, rowHeight, view.length);
  const { actions, onKeyDown, onFocus } = useGridHandlers(props);
  const active = cursor.position;

  // The active and edited rows stay mounted wherever the list is scrolled.
  const editedRow = editing.edit ? view.indexOf(editing.edit.id) : -1;
  const shown = new Set([active.row, editedRow]);
  for (let index = rows.start; index < rows.end; index += 1) shown.add(index);
  const indexes = [...shown].filter((i) => i >= 0 && i < view.length).sort((a, b) => a - b);

  const style = {
    '--rdi-row-h': `${rowHeight}px`,
    '--rdi-fields': fields.length,
  } as CSSProperties;

  return (
    <div
      ref={box}
      className="rdi-grid"
      role="grid"
      aria-label={labels.table}
      aria-rowcount={view.length + 1}
      aria-colcount={fields.length + LEAD_COLUMNS}
      aria-multiselectable="true"
      style={style}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
    >
      <div role="row" aria-rowindex={1} className="rdi-row rdi-head">
        <div role="columnheader" className="rdi-cell">
          <label className="rdi-hit">
            <input
              type="checkbox"
              checked={grid.allSelected}
              aria-label={labels.selectAll}
              onChange={grid.toggleAll}
            />
          </label>
        </div>
        <div role="columnheader" className="rdi-cell">
          {labels.rowNumber}
        </div>
        {fields.map((field) => (
          <div key={field.key} role="columnheader" className="rdi-cell">
            <span className="rdi-value">{field.label}</span>
          </div>
        ))}
      </div>
      <div role="rowgroup" className="rdi-rows" style={{ height: rows.height }}>
        {indexes.map((index) => {
          const id = view[index]!;
          return (
            <GridRow
              key={id}
              id={id}
              index={index}
              top={rows.top(index)}
              version={props.version}
              model={model}
              server={server}
              fields={fields}
              labels={labels}
              locale={props.locale}
              activeCol={index === active.row ? active.col : null}
              edit={editing.edit?.id === id ? editing.edit : null}
              selected={grid.selected.has(id)}
              actions={actions}
            />
          );
        })}
      </div>
    </div>
  );
}
