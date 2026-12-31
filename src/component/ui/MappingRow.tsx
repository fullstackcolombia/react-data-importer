/** One field and the column that feeds it (RD-10). */
import { useId, useMemo } from 'react';
import { convertValue } from '../../core/convert/convert';
import type { ImportField } from '../../core/types';
import { displayValue, longDate, type Locale } from '../display';
import { fill, type Labels } from '../labels';
import { columnSamples, type ColumnScan } from '../preview';
import type { Table } from '../table';

interface Props {
  field: ImportField;
  table: Table;
  column: number | null;
  /** Present once the column has been read, when its format had to be detected. */
  scan?: ColumnScan;
  labels: Labels;
  locale: Locale;
  onChange: (column: number | null) => void;
}

export function MappingRow({ field, table, column, scan, labels, locale, onChange }: Props) {
  const id = useId();
  const samples = useMemo(
    () => (column === null ? [] : columnSamples(table.rows, column)),
    [table, column],
  );
  const doubt = scan?.doubt;
  const result = doubt === undefined ? undefined : convertValue(doubt, field, scan!.format);
  let reading = '';
  if (result !== undefined) {
    reading =
      field.type === 'date'
        ? longDate(String(result), locale)
        : displayValue(result, field, labels, locale);
  }

  return (
    <li className="rdi-field">
      <div>
        <label htmlFor={id}>{field.label}</label>
        {field.required && <span className="rdi-required">{labels.requiredMark}</span>}
        {field.description && <p className="rdi-muted">{field.description}</p>}
      </div>
      <select
        id={id}
        value={column ?? ''}
        aria-required={field.required}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      >
        <option value="">{labels.notImported}</option>
        {table.headers.map((header, index) => (
          <option key={index} value={index}>
            {header}
          </option>
        ))}
      </select>
      <ul className="rdi-samples" aria-label={labels.sample}>
        {samples.map((sample, index) => (
          <li key={index}>{sample}</li>
        ))}
      </ul>
      {reading !== '' && (
        <p className="rdi-warning">{fill(labels.ambiguous, { value: doubt, result: reading })}</p>
      )}
    </li>
  );
}
