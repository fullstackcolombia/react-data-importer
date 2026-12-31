/**
 * `<DataImporter>` (RD-09 to RD-14): composes the wizard state and the step views.
 */
import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  type ClipboardEvent,
  type ReactElement,
  type Ref,
} from 'react';
import type { CellValue, FileKind } from '../core/types';
import { countsText } from './counts';
import { useImporter } from './hooks/useImporter';
import { useStepEffects } from './hooks/useStepEffects';
import { fill, issueMessages, LABELS } from './labels';
import { countErrors } from './rows';
import type { DataImporterHandle, DataImporterProps } from './types';
import { DoneStep } from './ui/DoneStep';
import { MappingStep } from './ui/MappingStep';
import { ReviewStep } from './ui/ReviewStep';
import { SheetStep } from './ui/SheetStep';
import { UploadStep } from './ui/UploadStep';

const ALL_KINDS: FileKind[] = ['csv', 'tsv', 'xlsx'];
const EXTENSIONS: Record<FileKind, string> = { csv: '.csv,.txt', tsv: '.tsv,.txt', xlsx: '.xlsx' };

function Importer<T>(props: DataImporterProps<T>, ref: Ref<DataImporterHandle>) {
  const { fields, locale = 'en', theme = 'auto', disabled = false, accept = ALL_KINDS } = props;
  const labels = useMemo(() => ({ ...LABELS[locale], ...props.labels }), [locale, props.labels]);
  const messages = useMemo(() => issueMessages(labels), [labels]);
  const importer = useImporter(props, labels, messages);
  const { step, source, reader, review, model } = importer;

  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useStepEffects(step, root, props.onStepChange);
  const openFileDialog = () => {
    if (!disabled) input.current?.click();
  };
  useImperativeHandle(ref, () => ({
    reset: importer.reset,
    openFileDialog,
    // The handle is replaced on every commit, so this is never a render behind.
    getStep: () => step,
  }));

  /** Cells copied from a spreadsheet arrive as tab separated text. */
  const onPaste = (event: ClipboardEvent) => {
    const text = event.clipboardData.getData('text/plain');
    if (disabled || step !== 'upload' || !/[\t\n]/.test(text.trim())) return;
    event.preventDefault();
    importer.load(new Blob([`sep=\t\n${text}`]), labels.pastedName);
  };

  let announcement = '';
  if (reader.reading) {
    const percent = Math.floor(reader.reading.progress * 4) * 25;
    announcement = `${fill(labels.reading, { name: reader.reading.name })} ${percent}%`;
  } else if (review.building !== null) {
    announcement = labels.checking;
  } else if (step === 'review' && model) {
    const errors = countErrors(model, review.server);
    announcement = countsText(labels, locale, model.size() - errors, errors);
  }

  return (
    <div
      ref={root}
      className={props.className ? `rdi-root ${props.className}` : 'rdi-root'}
      style={props.style}
      data-theme={theme}
      lang={locale}
      role="group"
      aria-label={labels.importer}
      // Focusable by click, so that pasting works anywhere inside.
      tabIndex={-1}
      onPaste={onPaste}
    >
      <fieldset className="rdi-body" disabled={disabled}>
        {step === 'upload' && (
          <UploadStep
            fields={fields}
            labels={labels}
            locale={locale}
            accept={accept}
            maxFileSize={props.maxFileSize ?? 10 * 1024 * 1024}
            maxRows={props.maxRows ?? 50_000}
            template={props.template ?? true}
            numberFormat={props.numberFormat}
            dateFormat={props.dateFormat}
            disabled={disabled}
            reading={reader.reading}
            error={reader.error}
            onChoose={openFileDialog}
            onFile={importer.load}
            onStop={reader.clear}
          />
        )}
        {step === 'sheet' && source && (
          <SheetStep
            source={source}
            selection={importer.selection}
            labels={labels}
            onSheet={importer.selectSheet}
            onHeader={(header) => importer.setSelection({ ...importer.selection, header })}
            onBack={importer.reset}
            onNext={() => importer.setStep('mapping')}
          />
        )}
        {step === 'mapping' && (
          <MappingStep importer={importer} fields={fields} labels={labels} locale={locale} />
        )}
        {step === 'review' && model && (
          <ReviewStep
            importer={importer}
            model={model}
            fields={fields}
            labels={labels}
            locale={locale}
            skip={props.invalidRows === 'skip'}
            xlsx={accept.includes('xlsx')}
            disabled={disabled}
          />
        )}
        {step === 'done' && importer.sending.summary && (
          <DoneStep
            summary={importer.sending.summary}
            labels={labels}
            locale={locale}
            onAgain={importer.reset}
          />
        )}
        {props.onCancel && step !== 'done' && (
          <button type="button" className="rdi-button rdi-cancel" onClick={props.onCancel}>
            {labels.cancel}
          </button>
        )}
      </fieldset>
      <input
        ref={input}
        type="file"
        hidden
        data-rdi-input
        accept={accept.map((kind) => EXTENSIONS[kind]).join(',')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same file again is noticed.
          event.target.value = '';
          if (file) importer.load(file);
        }}
      />
      <div className="rdi-sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}

export const DataImporter = forwardRef(Importer) as <T = Record<string, CellValue>>(
  props: DataImporterProps<T> & { ref?: Ref<DataImporterHandle> },
) => ReactElement;
