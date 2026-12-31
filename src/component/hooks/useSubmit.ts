/**
 * Calls `onComplete` once at a time (RD-12). A reset or unmount while it runs discards the
 * answer; a failure keeps every correction.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { DataImporterError } from '../../core/errors';
import type { CellIssue, ImportResult } from '../../core/types';
import { useLatest } from './useLatest';

type Answer = void | { issues: CellIssue[] };

export interface SubmitCallbacks<T> {
  onComplete: (result: ImportResult<T>) => Answer | Promise<Answer>;
  onError?: (error: DataImporterError) => void;
}

export interface Summary {
  imported: number;
  skipped: number;
}

export function useSubmit<T>(callbacks: SubmitCallbacks<T>) {
  const latest = useLatest(callbacks);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DataImporterError | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  /** Ref rather than state: two clicks can arrive before the next render. */
  const running = useRef<number | null>(null);
  const turn = useRef(0);

  const reset = useCallback(() => {
    turn.current += 1;
    running.current = null;
    setBusy(false);
    setError(null);
    setSummary(null);
  }, []);

  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  /** @returns The issues sent back by the application, if any. */
  const submit = useCallback(
    async (result: ImportResult<T>): Promise<CellIssue[] | null> => {
      if (running.current !== null || result.rows.length === 0) return null;
      const own = (turn.current += 1);
      running.current = own;
      setBusy(true);
      setError(null);
      try {
        const answer = await latest.current.onComplete(result);
        if (turn.current !== own) return null;
        if (answer?.issues.length) return answer.issues;
        setSummary({ imported: result.rows.length, skipped: result.skipped.length });
        return null;
      } catch (cause) {
        if (turn.current !== own) return null;
        const failure = new DataImporterError('SUBMIT_FAILED', 'onComplete failed.', cause);
        setError(failure);
        latest.current.onError?.(failure);
        return null;
      } finally {
        if (running.current === own) {
          running.current = null;
          setBusy(false);
        }
      }
    },
    [latest],
  );

  return { busy, error, summary, submit, reset };
}
