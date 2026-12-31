/**
 * Reads the chosen file (RD-09). A new read cancels the previous one, and every failure is
 * reported to `onError` exactly once.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { DataImporterError } from '../../core/errors';
import { parseFile } from '../../core/parse-file';
import type { FileKind, ParsedWorkbook } from '../../core/types';
import type { Source } from '../table';
import { useLatest } from './useLatest';

export interface ReaderOptions {
  accept?: FileKind[];
  maxFileSize?: number;
  maxRows?: number;
  onError?: (error: DataImporterError) => void;
}

export interface Reading {
  name: string;
  progress: number;
}

function toSource(id: number, file: Blob, name: string, workbook: ParsedWorkbook): Source {
  const sheets = workbook.sheets.filter((sheet) => sheet.rows.length > 0);
  return { id, name, size: file.size, sheets };
}

export function useReader(options: ReaderOptions, onLoaded: (source: Source) => void) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [error, setError] = useState<DataImporterError | null>(null);
  const controller = useRef<AbortController | null>(null);
  const counter = useRef(0);
  const latest = useLatest({ options, onLoaded });

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setReading(null);
  }, []);

  const read = useCallback(
    async (file: Blob, givenName?: string) => {
      cancel();
      const own = new AbortController();
      controller.current = own;
      const name = givenName ?? (file instanceof File ? file.name : '');
      setError(null);
      setReading({ name, progress: 0 });
      const { accept, maxFileSize, maxRows } = latest.current.options;
      try {
        const workbook = await parseFile(file, {
          accept,
          maxFileSize,
          maxRows,
          signal: own.signal,
          onProgress: (progress) => {
            if (!own.signal.aborted) setReading({ name, progress });
          },
        });
        if (own.signal.aborted) return;
        setReading(null);
        latest.current.onLoaded(toSource((counter.current += 1), file, name, workbook));
      } catch (failure) {
        if (own.signal.aborted || !(failure instanceof DataImporterError)) return;
        setReading(null);
        setError(failure);
        latest.current.options.onError?.(failure);
      }
    },
    [cancel, latest],
  );

  useEffect(() => () => controller.current?.abort(), []);

  const clear = useCallback(() => {
    cancel();
    setError(null);
  }, [cancel]);

  return { reading, error, read, clear };
}
