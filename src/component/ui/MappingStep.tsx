/** Relates each field to a column and shows the formats that apply (RD-10). */
import { useRef } from 'react';
import type { DateFormat, ImportField, NumberFormat } from '../../core/types';
import type { Locale } from '../display';
import { useColumnScans } from '../hooks/useColumnScans';
import type { Importer } from '../hooks/useImporter';
import { fill, type Labels } from '../labels';
import { MappingRow } from './MappingRow';
import { Progress } from './Progress';
import { StepTitle } from './StepTitle';

const NO_ROWS: never[] = [];

interface Props {
  importer: Importer;
  fields: ImportField[];
  labels: Labels;
  locale: Locale;
}

export function MappingStep({ importer, fields, labels, locale }: Props) {
  const { table, mapping, numberFormat, dateFormat, review } = importer;
  const next = useRef<HTMLButtonElement>(null);
  const formats = { numberFormat, dateFormat };
  const { scans, pending } = useColumnScans(table?.rows ?? NO_ROWS, fields, mapping, formats);
  if (!table) return null;
  const missing = fields.filter((field) => field.required && mapping[field.key] === null);
  const uses = (...types: string[]) => fields.some((f) => types.includes(f.type ?? 'text'));
  const building = review.building !== null;
  // Not before the ambiguity warnings are known.
  const blocked = missing.length > 0 || building || pending;

  return (
    <>
      <StepTitle>{labels.mappingTitle}</StepTitle>
      {/* Locked while checking, so the review matches what is shown here. */}
      <fieldset className="rdi-body" disabled={building}>
        <div className="rdi-options">
          {uses('number', 'integer') && (
            <label>
              {labels.numberFormat}
              <select
                value={numberFormat}
                onChange={(e) => importer.setNumberFormat(e.target.value as NumberFormat)}
              >
                <option value="auto">{labels.auto}</option>
                <option value="comma">{labels.numberComma}</option>
                <option value="dot">{labels.numberDot}</option>
              </select>
            </label>
          )}
          {uses('date') && (
            <label>
              {labels.dateFormat}
              <select
                value={dateFormat}
                onChange={(e) => importer.setDateFormat(e.target.value as DateFormat)}
              >
                <option value="auto">{labels.auto}</option>
                <option value="dmy">{labels.dateDmy}</option>
                <option value="mdy">{labels.dateMdy}</option>
                <option value="ymd">{labels.dateYmd}</option>
              </select>
            </label>
          )}
        </div>
        <ul className="rdi-fields">
          {fields.map((field) => (
            <MappingRow
              key={field.key}
              field={field}
              table={table}
              column={mapping[field.key] ?? null}
              scan={scans[field.key]}
              labels={labels}
              locale={locale}
              onChange={(column) => importer.assign(field.key, column)}
            />
          ))}
        </ul>
      </fieldset>
      {missing.length > 0 && (
        <p className="rdi-warning" role="status">
          {fill(labels.missingRequired, { fields: missing.map((f) => f.label).join(', ') })}
        </p>
      )}
      {pending && <p className="rdi-muted">{labels.checking}</p>}
      {building && (
        <Progress
          label={labels.checking}
          value={review.building ?? 0}
          stopLabel={labels.cancelRead}
          onStop={() => {
            review.abort();
            next.current?.focus();
          }}
        />
      )}
      <div className="rdi-actions">
        <button
          type="button"
          className="rdi-button"
          onClick={() => {
            review.abort();
            importer.setStep('sheet');
          }}
        >
          {labels.back}
        </button>
        {/* `aria-disabled` keeps the focus on the button while it waits. */}
        <button
          ref={next}
          type="button"
          className="rdi-button rdi-primary"
          aria-disabled={blocked}
          onClick={() => !blocked && void importer.openReview()}
        >
          {labels.next}
        </button>
      </div>
    </>
  );
}
