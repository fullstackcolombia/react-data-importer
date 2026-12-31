/** Choice of sheet and header row, with a preview (RD-09). */
import { cellText, isBlank } from '../../core/values';
import { fill, type Labels } from '../labels';
import type { Selection, Source } from '../table';
import { StepTitle } from './StepTitle';

const PREVIEW_ROWS = 8;
const PREVIEW_COLUMNS = 20;
const HEADER_CHOICES = 20;

interface Props {
  source: Source;
  selection: Selection;
  labels: Labels;
  onSheet: (sheet: number) => void;
  onHeader: (header: number | null) => void;
  onBack: () => void;
  onNext: () => void;
}

export function SheetStep({ source, selection, labels, ...actions }: Props) {
  const rows = source.sheets[selection.sheet]?.rows ?? [];
  const { header } = selection;
  const from = Math.max(0, (header ?? 0) - 2);
  const hasData = rows.slice((header ?? -1) + 1).some((row) => !row.every(isBlank));

  return (
    <>
      <StepTitle>{labels.sheetTitle}</StepTitle>
      <div className="rdi-options">
        {source.sheets.length > 1 && (
          <label>
            {labels.sheet}
            <select
              value={selection.sheet}
              onChange={(e) => actions.onSheet(Number(e.target.value))}
            >
              {source.sheets.map((sheet, index) => (
                <option key={sheet.name} value={index}>
                  {sheet.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {labels.headerRow}
          <select
            value={header ?? ''}
            onChange={(e) =>
              actions.onHeader(e.target.value === '' ? null : Number(e.target.value))
            }
          >
            <option value="">{labels.noHeader}</option>
            {rows.slice(0, HEADER_CHOICES).map((_, index) => (
              <option key={index} value={index}>
                {fill(labels.rowOption, { row: index + 1 })}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="rdi-scroll" tabIndex={0} role="region" aria-label={labels.preview}>
        <table className="rdi-preview">
          <tbody>
            {rows.slice(from, from + PREVIEW_ROWS).map((row, offset) => (
              <tr key={offset} className={from + offset === header ? 'rdi-is-header' : undefined}>
                <th scope="row">{from + offset + 1}</th>
                {row.slice(0, PREVIEW_COLUMNS).map((cell, column) => (
                  <td key={column}>{cellText(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rdi-actions">
        <button type="button" className="rdi-button" onClick={actions.onBack}>
          {labels.otherFile}
        </button>
        <button
          type="button"
          className="rdi-button rdi-primary"
          disabled={!hasData}
          onClick={actions.onNext}
        >
          {labels.next}
        </button>
      </div>
    </>
  );
}
