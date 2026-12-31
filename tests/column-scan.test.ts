import { describe, expect, it, vi } from 'vitest';
import { scanColumn } from '../src/component/preview';
import { createTask } from '../src/core/task';
import type { CellValue, ImportField } from '../src/core/types';
import { createImportModel } from '../src/core/validate/model';

const field: ImportField = { key: 'total', label: 'Total', type: 'number' };

/** 5 000 ambiguous values, with the deciding one at the very end. */
const rows: CellValue[][] = [
  ...Array.from({ length: 5000 }, (): CellValue[] => ['1,234']),
  ['1,5'],
];

describe('column scan (freeze while mapping)', () => {
  it('yields while it reads, and agrees with the model on late evidence', async () => {
    const task = createTask();
    const checkpoint = vi.spyOn(task, 'checkpoint');
    const scan = await scanColumn(rows, 0, field, {}, task);
    expect(checkpoint.mock.calls.length).toBeGreaterThan(10);

    const model = await createImportModel(rows, [field], { mapping: { total: 0 } }, createTask());
    expect(scan.format).toEqual(model.formats().total);
    expect(scan.doubt).toBeUndefined();
  });

  it('stops when it is cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    const task = createTask(controller.signal);
    await expect(scanColumn(rows, 0, field, {}, task)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('keeps the format when rows are removed', async () => {
    const data: CellValue[][] = [['1,5'], ['1,234']];
    const model = await createImportModel(data, [field], { mapping: { total: 0 } }, createTask());
    model.removeRows(new Set([0]));
    await model.configure({}, createTask());
    expect(model.formats().total?.numberFormat).toBe('comma');
  });
});
