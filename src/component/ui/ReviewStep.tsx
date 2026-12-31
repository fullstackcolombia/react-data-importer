/** Review and correct the rows, then import them (RD-11, RD-12). */
import { useRef } from 'react';
import { errorRowsCsv } from '../../core/csv/files';
import type { ImportField } from '../../core/types';
import type { ImportModel } from '../../core/validate/model';
import { errorRowsXlsx } from '../../core/xlsx/files';
import type { Locale } from '../display';
import { downloadFile } from '../download';
import { useCellEditing } from '../hooks/useCellEditing';
import { LEAD_COLUMNS, useGridCursor } from '../hooks/useGridCursor';
import { useGridView } from '../hooks/useGridView';
import type { Importer } from '../hooks/useImporter';
import { useRowHeight } from '../hooks/useRowHeight';
import { fill, type Labels } from '../labels';
import { nextError } from '../nextError';
import { countErrors, fullRow, hasIssue, issueOf } from '../rows';
import { Grid } from './Grid';
import { ReviewToolbar } from './ReviewToolbar';
import { StepTitle } from './StepTitle';
import { SubmitBar } from './SubmitBar';

interface Props {
  importer: Importer;
  model: ImportModel;
  fields: ImportField[];
  labels: Labels;
  locale: Locale;
  skip: boolean;
  disabled: boolean;
  /** Download the rows with errors as Excel instead of CSV. */
  xlsx: boolean;
}

export function ReviewStep({
  importer,
  model,
  fields,
  labels,
  locale,
  skip,
  disabled,
  xlsx,
}: Props) {
  const { review, sending } = importer;
  const { server, version } = review;
  const readOnly = disabled || sending.busy;
  const grid = useGridView(model, server, version);
  const box = useRef<HTMLDivElement>(null);
  const rowHeight = useRowHeight();
  const cursor = useGridCursor(grid.view, box, rowHeight);
  const editing = useCellEditing((id, key, value) => {
    grid.keep(id);
    review.setCell(id, key, value);
  });

  const errors = countErrors(model, server);
  const total = model.size();
  const { position, activeId } = cursor;
  const activeField = fields[position.col - LEAD_COLUMNS];
  const activeIssue =
    activeId !== undefined && activeField
      ? issueOf(model, server, activeId, activeField.key)
      : undefined;

  const download = () => {
    const rows = model
      .ids()
      .filter((id) => hasIssue(model, server, id))
      .map((id) => ({ ...fullRow(model, server, fields, id), values: model.getRaw(id) }));
    const headers = { rowHeader: labels.rowNumber, issuesHeader: labels.errorsHeader };
    const delimiter = locale === 'es' ? (';' as const) : (',' as const);
    const content = xlsx
      ? errorRowsXlsx(fields, rows, headers)
      : errorRowsCsv(fields, rows, { ...headers, delimiter });
    downloadFile(labels.errorsName, content);
  };

  /** Deletes the selection and leaves the focus on the row that takes its place. */
  const remove = () => {
    const gone = grid.selected;
    const remaining = grid.view.filter((id) => !gone.has(id));
    const before = grid.view.slice(0, position.row).filter((id) => !gone.has(id)).length;
    const row = Math.min(before, remaining.length - 1);
    review.removeRows(gone);
    grid.clearSelection();
    const id = remaining[row];
    if (id !== undefined) cursor.focusCell(id, row, position.col, remaining.length);
    else box.current?.parentElement?.querySelector<HTMLElement>('[data-rdi-title]')?.focus();
  };

  return (
    <>
      <StepTitle>{labels.reviewTitle}</StepTitle>
      <ReviewToolbar
        labels={labels}
        locale={locale}
        valid={total - errors}
        errors={errors}
        selected={grid.selected.size}
        errorsOnly={grid.errorsOnly}
        disabled={readOnly}
        onToggleErrors={grid.toggleErrorsOnly}
        onNextError={() => {
          const found = nextError(model, server, fields, grid.view, position);
          if (found) cursor.moveTo(found);
        }}
        onDelete={remove}
        onDownload={download}
      />
      <Grid
        model={model}
        server={server}
        fields={fields}
        labels={labels}
        locale={locale}
        readOnly={readOnly}
        grid={grid}
        editing={editing}
        cursor={cursor}
        box={box}
        rowHeight={rowHeight}
        version={version}
      />
      {grid.view.length === 0 && <p className="rdi-muted">{labels.noRows}</p>}
      {/* Visible text of the active cell's error; screen readers get it from the cell. */}
      <p className="rdi-cell-error" aria-hidden="true">
        {activeIssue &&
          fill(labels.cellError, {
            row: activeIssue.row,
            message: activeIssue.message,
          })}
      </p>
      <SubmitBar
        labels={labels}
        locale={locale}
        valid={total - errors}
        errors={errors}
        skip={skip}
        busy={sending.busy}
        disabled={disabled}
        error={sending.error}
        server={server}
        onBack={() => importer.setStep('mapping')}
        onImport={() => void importer.submit()}
      />
    </>
  );
}
