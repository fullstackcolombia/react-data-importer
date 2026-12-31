/**
 * State of the wizard (RD-09 to RD-12): which step is shown and what moves between steps. The
 * work itself lives in the reader, mapping, review and submit hooks.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectHeaderRow } from '../../core/match/header-row';
import type { CellValue, DateFormat, NumberFormat } from '../../core/types';
import type { MessageProvider } from '../../core/validate/messages';
import type { Labels } from '../labels';
import { localize } from '../rows';
import { buildImportResult, placeServerIssues } from '../submit';
import { buildTable, initialSelection, isHeaderClear, type Selection, type Source } from '../table';
import type { DataImporterProps, ImportStep } from '../types';
import { useMapping } from './useMapping';
import { useReader } from './useReader';
import { useReview } from './useReview';
import { useSubmit } from './useSubmit';

export function useImporter<T>(
  props: DataImporterProps<T>,
  labels: Labels,
  messages: MessageProvider,
) {
  const { fields } = props;
  const [chosenStep, setStep] = useState<ImportStep>('upload');
  const [source, setSource] = useState<Source | null>(null);
  const [selection, setSelection] = useState<Selection>({ sheet: 0, header: 0 });
  /** What the user picked on screen wins over the props. */
  const [chosenNumber, setNumberFormat] = useState<NumberFormat>();
  const [chosenDate, setDateFormat] = useState<DateFormat>();
  const numberFormat = chosenNumber ?? props.numberFormat ?? 'auto';
  const dateFormat = chosenDate ?? props.dateFormat ?? 'auto';

  const review = useReview(fields);
  const sending = useSubmit<T>(props);
  const step: ImportStep = sending.summary ? 'done' : chosenStep;

  const resetReview = review.reset;
  const resetSubmit = sending.reset;
  const restart = useCallback(() => {
    resetReview();
    resetSubmit();
    setSource(null);
    setStep('upload');
  }, [resetReview, resetSubmit]);

  const reader = useReader(props, (next) => {
    const first = initialSelection(next);
    setSource(next);
    setSelection(first);
    const clear =
      next.sheets.length === 1 && isHeaderClear(next.sheets[0]!.rows, first.header ?? 0);
    setStep(clear ? 'mapping' : 'sheet');
  });
  const { read, clear } = reader;

  const load = useCallback(
    (file: Blob, name?: string) => {
      restart();
      void read(file, name);
    },
    [restart, read],
  );

  const reset = useCallback(() => {
    clear();
    restart();
  }, [clear, restart]);

  // Deferred a tick so that StrictMode's discarded first run never starts a read.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    const { file } = props;
    if (!file) return;
    const timer = setTimeout(() => loadRef.current(file));
    return () => clearTimeout(timer);
  }, [props.file]); // eslint-disable-line react-hooks/exhaustive-deps

  const table = useMemo(
    () => source && buildTable(source, selection, labels.columnName),
    [source, selection, labels.columnName],
  );
  const { mapping, assign } = useMapping(props, table);
  const model = useMemo(
    () => review.model && localize(review.model, messages),
    [review.model, messages],
  );

  const selectSheet = (sheet: number) => {
    const rows: CellValue[][] = source?.sheets[sheet]?.rows ?? [];
    setSelection({ sheet, header: detectHeaderRow(rows) });
  };

  const openReview = async () => {
    if (!table) return;
    const options = {
      mapping,
      numberFormat,
      dateFormat,
      firstRowNumber: table.firstRowNumber,
    };
    if (await review.open(table, options)) setStep('review');
  };

  const submit = async () => {
    const { server } = review;
    if (!model || !source || sending.busy) return;
    const result = buildImportResult<T>(model, server, fields, source, selection, mapping);
    if (props.invalidRows !== 'skip' && result.skipped.length) return;
    review.setServer((previous) => ({ ...previous, general: [] }));
    const issues = await sending.submit(result);
    if (issues) review.setServer(placeServerIssues(issues, model, fields));
  };

  return {
    step,
    setStep,
    source,
    table,
    selection,
    setSelection,
    selectSheet,
    mapping,
    assign,
    numberFormat,
    setNumberFormat,
    dateFormat,
    setDateFormat,
    reader,
    review,
    model,
    sending,
    load,
    reset,
    openReview,
    submit,
  };
}

type State = ReturnType<typeof useImporter<unknown>>;
/** What the step views use; independent of the row type of the application. */
export type Importer = Omit<State, 'sending'> & {
  sending: Pick<State['sending'], 'busy' | 'error'>;
};
