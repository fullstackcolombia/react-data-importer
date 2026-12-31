/**
 * A row of the review table (RD-11). Memoised: scrolling renders only the rows that come into
 * view. `version` tells it that the content of the mutable model changed.
 */
import { memo } from 'react';
import type { CellValue, ImportField } from '../../core/types';
import { cellText } from '../../core/values';
import type { ImportModel } from '../../core/validate/model';
import { displayValue, type Locale } from '../display';
import type { Edit, EditorActions } from '../hooks/useCellEditing';
import { LEAD_COLUMNS } from '../hooks/useGridCursor';
import type { ServerIssues } from '../hooks/useReview';
import { fill, type Labels } from '../labels';
import { issueOf } from '../rows';
import { CellEditor } from './CellEditor';
import { GridCell } from './GridCell';

/** Stable for the life of the table. */
export interface RowActions {
  select(id: number): void;
  activate(id: number, col: number): void;
  edit(id: number, col: number): void;
  editor: EditorActions;
}

export interface RowProps {
  id: number;
  index: number;
  top: number;
  version: number;
  model: ImportModel;
  server: ServerIssues;
  fields: ImportField[];
  labels: Labels;
  locale: Locale;
  /** Active column, when this is the active row. */
  activeCol: number | null;
  /** The edit in progress, when it is in this row. */
  edit: Edit | null;
  selected: boolean;
  actions: RowActions;
}

/** The text an editor starts with: the choice made, or what was written. */
export function editorValue(value: CellValue, raw: CellValue, field: ImportField, bad: boolean) {
  const choice = field.type === 'select' || field.type === 'boolean';
  return cellText(choice && !bad ? value : raw);
}

function Row(props: RowProps) {
  const { id, index, top, model, server, fields, labels, edit, activeCol, actions } = props;
  const row = model.rowNumber(id);
  const { values } = model.getRow(id);
  const raw = model.getRaw(id);

  return (
    <div
      role="row"
      data-id={id}
      aria-rowindex={index + 2}
      aria-selected={props.selected}
      className="rdi-row"
      style={{ transform: `translateY(${top}px)` }}
    >
      <GridCell column={0} active={activeCol === 0} onActivate={() => actions.activate(id, 0)}>
        <label className="rdi-hit">
          <input
            type="checkbox"
            tabIndex={-1}
            checked={props.selected}
            aria-label={fill(labels.selectRow, { row })}
            onChange={() => actions.select(id)}
            onClick={(event) => event.stopPropagation()}
          />
        </label>
      </GridCell>
      <GridCell
        column={1}
        role="rowheader"
        active={activeCol === 1}
        onActivate={() => actions.activate(id, 1)}
      >
        {row}
      </GridCell>
      {fields.map((field, i) => {
        const col = i + LEAD_COLUMNS;
        const issue = issueOf(model, server, id, field.key);
        const isEditing = edit?.key === field.key;
        const value = values[field.key] ?? null;
        return (
          <GridCell
            key={field.key}
            column={col}
            active={activeCol === col && !isEditing}
            error={issue?.message}
            // A click inside the editor must not take the focus away from it.
            onActivate={() => !isEditing && actions.activate(id, col)}
            onEdit={isEditing ? undefined : () => actions.edit(id, col)}
          >
            {isEditing ? (
              <CellEditor
                field={field}
                draft={edit.draft}
                actions={actions.editor}
                labels={labels}
                label={fill(labels.editCell, { field: field.label, row })}
              />
            ) : (
              <span className="rdi-value">
                {issue
                  ? cellText(raw[field.key] ?? null)
                  : displayValue(value, field, labels, props.locale)}
              </span>
            )}
          </GridCell>
        );
      })}
    </div>
  );
}

export const GridRow = memo(Row);
