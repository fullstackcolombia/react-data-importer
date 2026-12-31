/** Summary of a finished import (RD-12). */
import type { Summary } from '../hooks/useSubmit';
import type { Locale } from '../display';
import { fill, plural, type Labels } from '../labels';
import { StepTitle } from './StepTitle';

interface Props {
  summary: Summary;
  labels: Labels;
  locale: Locale;
  onAgain: () => void;
}

export function DoneStep({ summary, labels, locale, onAgain }: Props) {
  const text = fill(labels.doneSummary, {
    imported: plural(labels, locale, 'importedRows', summary.imported),
    skipped: plural(labels, locale, 'skippedRows', summary.skipped),
  });
  return (
    <>
      <StepTitle>{labels.doneTitle}</StepTitle>
      <p>{text}</p>
      <div className="rdi-actions">
        <button type="button" className="rdi-button rdi-primary" onClick={onAgain}>
          {labels.importAnother}
        </button>
      </div>
    </>
  );
}
