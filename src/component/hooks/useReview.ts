/**
 * Keeps the validation model and the server's issues (RD-11, RD-12). The model survives going
 * back: it is only rebuilt for other data, and reconfigured when mapping or format change.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createTask } from '../../core/task';
import type { CellValue, ImportField } from '../../core/types';
import { createImportModel, type ImportModel } from '../../core/validate/model';
import type { ModelOptions } from '../../core/validate/types';
import type { Table } from '../table';

export interface ServerIssues {
  /** Messages by row id and field key. */
  cells: Map<number, Map<string, string>>;
  /** Problems that point to no cell. */
  general: { row: number; message: string }[];
}

export const noServerIssues = (): ServerIssues => ({ cells: new Map(), general: [] });

interface Built {
  table: string;
  settings: string;
  model: ImportModel;
}

const settingsOf = ({ mapping, numberFormat, dateFormat }: ModelOptions) =>
  JSON.stringify([mapping, numberFormat, dateFormat]);

export function useReview(fields: ImportField[]) {
  const built = useRef<Built | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [model, setModel] = useState<ImportModel | null>(null);
  const [building, setBuilding] = useState<number | null>(null);
  const [server, setServer] = useState<ServerIssues>(noServerIssues);
  /** The model is mutable; this tells React that its content changed. */
  const [version, setVersion] = useState(0);

  const abort = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setBuilding(null);
  }, []);

  const reset = useCallback(() => {
    abort();
    built.current = null;
    setModel(null);
    setServer(noServerIssues());
  }, [abort]);

  useEffect(() => () => controller.current?.abort(), []);

  /** @returns `false` when it was cancelled. */
  const open = useCallback(
    async (table: Table, options: ModelOptions): Promise<boolean> => {
      abort();
      const current = built.current;
      const settings = settingsOf(options);
      if (current?.table === table.key && current.settings === settings) return true;
      const own = new AbortController();
      controller.current = own;
      setBuilding(0);
      const task = createTask(own.signal, (progress) => {
        if (!own.signal.aborted) setBuilding(progress);
      });
      try {
        let next: ImportModel;
        if (current?.table === table.key) {
          await current.model.configure(options, task);
          next = current.model;
        } else {
          next = await createImportModel(table.rows, fields, options, task);
        }
        if (own.signal.aborted) return false;
        built.current = { table: table.key, settings, model: next };
        setModel(next);
        setServer(noServerIssues());
        setVersion((value) => value + 1);
        setBuilding(null);
        return true;
      } catch (error) {
        if (own.signal.aborted) return false;
        setBuilding(null);
        throw error;
      }
    },
    [abort, fields],
  );

  const setCell = useCallback(
    (id: number, key: string, value: CellValue) => {
      model?.setCell(id, key, value);
      setServer((previous) => {
        const cells = previous.cells.get(id);
        if (!cells?.has(key)) return previous;
        const rest = new Map(cells);
        rest.delete(key);
        const all = new Map(previous.cells);
        if (rest.size) all.set(id, rest);
        else all.delete(id);
        return { ...previous, cells: all };
      });
      setVersion((value) => value + 1);
    },
    [model],
  );

  const removeRows = useCallback(
    (ids: Iterable<number>) => {
      const removed = [...ids];
      model?.removeRows(removed);
      setServer((previous) => {
        const cells = new Map(previous.cells);
        removed.forEach((id) => cells.delete(id));
        return { ...previous, cells };
      });
      setVersion((value) => value + 1);
    },
    [model],
  );

  return { model, version, building, server, setServer, open, abort, reset, setCell, removeRows };
}

export type Review = ReturnType<typeof useReview>;
