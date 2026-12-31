/**
 * Detected format of every mapped number or date column (RD-10), computed outside render and
 * remembered while the data is the same.
 */
import { useEffect, useState } from 'react';
import type { FormatOptions } from '../../core/convert/format';
import { createTask } from '../../core/task';
import type { CellValue, ColumnMapping, ImportField } from '../../core/types';
import { scanColumn, type ColumnScan } from '../preview';
import { useLatest } from './useLatest';

const cache = new WeakMap<CellValue[][], Map<string, ColumnScan>>();

/** What a scan depends on; `null` when the field has no format to detect. */
function scanKey(field: ImportField, column: number | null, formats: FormatOptions) {
  const isNumber = field.type === 'number' || field.type === 'integer';
  if (column === null || (!isNumber && field.type !== 'date')) return null;
  const chosen = (isNumber ? formats.numberFormat : formats.dateFormat) ?? 'auto';
  return chosen === 'auto' ? `${column}|${isNumber ? 'number' : 'date'}` : null;
}

export function useColumnScans(
  rows: CellValue[][],
  fields: ImportField[],
  mapping: ColumnMapping,
  formats: FormatOptions,
) {
  const keys = fields.map((field) => scanKey(field, mapping[field.key] ?? null, formats));
  const wanted = keys.join(' ');
  const [, setFinished] = useState(0);
  const latest = useLatest({ fields, keys });
  const known = cache.get(rows) ?? new Map<string, ColumnScan>();
  const pending = keys.some((key) => key !== null && !known.has(key));

  useEffect(() => {
    const controller = new AbortController();
    const done = cache.get(rows) ?? new Map<string, ColumnScan>();
    cache.set(rows, done);
    const run = async () => {
      const task = createTask(controller.signal);
      const { fields: list, keys: pendingKeys } = latest.current;
      for (const [i, key] of pendingKeys.entries()) {
        if (key === null || done.has(key)) continue;
        const column = Number(key.split('|')[0]);
        done.set(key, await scanColumn(rows, column, list[i]!, {}, task));
        setFinished((count) => count + 1);
      }
    };
    // The only failure is the abort of a scan that nobody waits for.
    run().catch(() => undefined);
    return () => controller.abort();
  }, [rows, wanted, latest]);

  const scans = Object.fromEntries(
    fields.map((field, i) => [field.key, keys[i] ? known.get(keys[i]) : undefined]),
  );
  return { scans, pending };
}
