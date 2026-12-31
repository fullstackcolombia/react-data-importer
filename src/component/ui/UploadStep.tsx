/** First step: choose, drop or paste a file (RD-09). */
import { useRef, useState, type DragEvent } from 'react';
import { templateCsv } from '../../core/csv/files';
import type { DataImporterError } from '../../core/errors';
import type { DateFormat, FileKind, ImportField, NumberFormat } from '../../core/types';
import { templateXlsx } from '../../core/xlsx/files';
import type { Locale } from '../display';
import { downloadFile } from '../download';
import type { Reading } from '../hooks/useReader';
import { errorText, fill, formatCount, type Labels } from '../labels';
import { Progress } from './Progress';
import { StepTitle } from './StepTitle';

interface Props {
  fields: ImportField[];
  labels: Labels;
  locale: Locale;
  accept: FileKind[];
  maxFileSize: number;
  maxRows: number;
  template: boolean;
  numberFormat?: NumberFormat;
  dateFormat?: DateFormat;
  disabled: boolean;
  reading: Reading | null;
  error: DataImporterError | null;
  onChoose: () => void;
  onFile: (file: File) => void;
  onStop: () => void;
}

export function UploadStep(props: Props) {
  const { labels, reading, error, disabled } = props;
  const [over, setOver] = useState(false);
  const choose = useRef<HTMLButtonElement>(null);
  const limits = fill(labels.limits, {
    size: Math.round((props.maxFileSize / (1024 * 1024)) * 10) / 10,
    rows: formatCount(props.maxRows, props.locale),
    formats: props.accept.map((kind) => kind.toUpperCase()).join(', '),
  });
  /** Excel when it can be read back; it opens with its columns in any regional setting. */
  const download = () => {
    const { fields, locale, numberFormat, dateFormat } = props;
    const content = props.accept.includes('xlsx')
      ? templateXlsx(fields, { numberFormat, dateFormat, yes: labels.yes, no: labels.no })
      : templateCsv(fields, { delimiter: locale === 'es' ? ';' : ',' });
    downloadFile(labels.templateName, content);
  };
  const onDrag = (event: DragEvent, entering: boolean) => {
    event.preventDefault();
    setOver(entering && !disabled);
  };

  return (
    <>
      <StepTitle>{labels.uploadTitle}</StepTitle>
      <div
        className={over ? 'rdi-drop rdi-drop-over' : 'rdi-drop'}
        onDragEnter={(event) => onDrag(event, true)}
        onDragOver={(event) => onDrag(event, true)}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(event) => {
          onDrag(event, false);
          const file = event.dataTransfer.files[0];
          if (file && !disabled) props.onFile(file);
        }}
      >
        <p>{labels.dropHint}</p>
        <div className="rdi-actions">
          <button
            ref={choose}
            type="button"
            className="rdi-button rdi-primary"
            onClick={props.onChoose}
          >
            {labels.chooseFile}
          </button>
          {props.template && (
            <button type="button" className="rdi-button" onClick={download}>
              {labels.downloadTemplate}
            </button>
          )}
        </div>
        <p className="rdi-muted">{limits}</p>
      </div>
      {reading && (
        <Progress
          label={fill(labels.reading, { name: reading.name })}
          value={reading.progress}
          stopLabel={labels.cancelRead}
          onStop={() => {
            props.onStop();
            choose.current?.focus();
          }}
        />
      )}
      {error && (
        <p className="rdi-alert" role="alert">
          {errorText(labels, error.code)}
        </p>
      )}
    </>
  );
}
