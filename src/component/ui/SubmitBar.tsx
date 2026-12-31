/** Problems of the last attempt and the import button (RD-12). */
import type { DataImporterError } from '../../core/errors';
import type { ServerIssues } from '../hooks/useReview';
import type { Locale } from '../display';
import { errorText, fill, plural, type Labels } from '../labels';

interface Props {
  labels: Labels;
  locale: Locale;
  valid: number;
  errors: number;
  skip: boolean;
  busy: boolean;
  disabled: boolean;
  error: DataImporterError | null;
  server: ServerIssues;
  onBack: () => void;
  onImport: () => void;
}

export function SubmitBar(props: Props) {
  const { labels, locale, valid, errors, skip, busy, server } = props;
  const rejected = server.cells.size > 0 || server.general.length > 0;
  const blocked = !skip && errors > 0;
  let note = '';
  if (valid === 0) note = labels.noValidRows;
  else if (blocked) note = labels.blocked;
  else if (errors > 0) note = plural(labels, locale, 'skippedNote', errors);

  return (
    <>
      {rejected && (
        <div className="rdi-alert" role="alert">
          <p>{labels.serverRejected}</p>
          {server.general.length > 0 && (
            <ul>
              {server.general.slice(0, 20).map((issue, index) => (
                <li key={index}>{fill(labels.serverRow, { ...issue })}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {props.error && (
        <p className="rdi-alert" role="alert">
          {errorText(labels, props.error.code)}
        </p>
      )}
      {note && <p className="rdi-muted">{note}</p>}
      <div className="rdi-actions">
        <button
          type="button"
          className="rdi-button"
          aria-disabled={busy}
          onClick={() => !busy && props.onBack()}
        >
          {labels.back}
        </button>
        <button
          type="button"
          className="rdi-button rdi-primary"
          disabled={props.disabled || blocked || valid === 0}
          // Not `disabled` while sending, which would drop the focus to the page.
          aria-disabled={busy}
          aria-busy={busy}
          onClick={() => !busy && props.onImport()}
        >
          {busy ? labels.importing : plural(labels, locale, 'importRows', valid)}
        </button>
      </div>
    </>
  );
}
