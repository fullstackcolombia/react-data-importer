/** Counts, filter and actions over the rows (RD-11). */
import { useState } from 'react';
import { countsText } from '../counts';
import type { Locale } from '../display';
import { plural, type Labels } from '../labels';

interface Props {
  labels: Labels;
  locale: Locale;
  valid: number;
  errors: number;
  selected: number;
  errorsOnly: boolean;
  disabled: boolean;
  onToggleErrors: () => void;
  onNextError: () => void;
  onDelete: () => void;
  onDownload: () => void;
}

export function ReviewToolbar(props: Props) {
  const { labels, locale, errors, selected, disabled } = props;
  /** `kept` returns the focus to the delete button after backing out. */
  const [asking, setAsking] = useState<'idle' | 'confirming' | 'kept'>('idle');
  const none = errors === 0;

  return (
    <div className="rdi-toolbar">
      <span className="rdi-counts">{countsText(labels, locale, props.valid, errors)}</span>
      <label className="rdi-check">
        <input type="checkbox" checked={props.errorsOnly} onChange={props.onToggleErrors} />
        {labels.errorsOnly}
      </label>
      {/* `aria-disabled`, so the focus stays when the last error goes away. */}
      <button
        type="button"
        className="rdi-button"
        aria-disabled={none}
        onClick={() => !none && props.onNextError()}
      >
        {labels.nextError}
      </button>
      <button
        type="button"
        className="rdi-button"
        aria-disabled={none}
        onClick={() => !none && props.onDownload()}
      >
        {labels.downloadErrors}
      </button>
      {selected > 0 && asking !== 'confirming' && (
        <button
          type="button"
          className="rdi-button"
          autoFocus={asking === 'kept'}
          disabled={disabled}
          onClick={() => setAsking('confirming')}
        >
          {plural(labels, locale, 'deleteSelected', selected)}
        </button>
      )}
      {selected > 0 && asking === 'confirming' && (
        <span
          className="rdi-confirm"
          role="group"
          aria-label={plural(labels, locale, 'confirmDelete', selected)}
        >
          {plural(labels, locale, 'confirmDelete', selected)}
          <button
            type="button"
            className="rdi-button rdi-danger"
            disabled={disabled}
            onClick={() => {
              setAsking('idle');
              props.onDelete();
            }}
          >
            {labels.confirm}
          </button>
          <button
            type="button"
            className="rdi-button"
            // The safe choice receives the focus.
            autoFocus
            onClick={() => setAsking('kept')}
          >
            {labels.keep}
          </button>
        </span>
      )}
    </div>
  );
}
