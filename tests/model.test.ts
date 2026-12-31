import { describe, expect, it, vi } from 'vitest';
import type { CellValue, ImportField } from '../src';
import { createTask } from '../src/core/task';
import { createImportModel, type ImportModel } from '../src/core/validate/model';

const fields: ImportField[] = [
  { key: 'code', label: 'Code', unique: true },
  { key: 'total', label: 'Total', type: 'number' },
];

const create = (rows: CellValue[][], list = fields) =>
  createImportModel(rows, list, { mapping: { code: 0, total: 1 } }, createTask());

const repeated = (model: ImportModel) => [...model.errorRows()].sort();

describe('incremental model', () => {
  it('updates every repeated row when one is edited or removed', async () => {
    const model = await create([['a'], ['a'], ['a'], ['b'], ['']].map((row) => [...row, 1]));
    expect(repeated(model)).toEqual([0, 1, 2]);

    expect(model.setCell(0, 'code', 'c').sort()).toEqual([0]);
    expect(repeated(model)).toEqual([1, 2]);
    expect(model.setCell(2, 'code', 'b').sort()).toEqual([1, 2, 3]);
    expect(repeated(model)).toEqual([2, 3]);
    expect(model.removeRows([3])).toEqual([2]);
    expect(repeated(model)).toEqual([]);
    expect(model.ids()).toEqual([0, 1, 2, 4]);
    expect(model.removeRows([3, 99])).toEqual([]);
  });

  it('keeps what the user types and the detected format', async () => {
    const model = await create([
      ['a', '1,5'],
      ['b', '2'],
    ]);
    model.setCell(1, 'total', '1.234');
    expect(model.getRaw(1).total).toBe('1.234');
    expect(model.getRow(1).values.total).toBe(1234);
    model.setCell(1, 'total', 'abc');
    expect(model.getRaw(1).total).toBe('abc');
    expect(model.getIssue(1, 'total')).toMatchObject({ row: 3, code: 'type' });
    expect(model.getIssue(1, 'code')).toBeUndefined();
    expect(model.formats()).toEqual({ total: { numberFormat: 'comma' } });
  });

  it('revalidates the whole edited row and no other', async () => {
    const validate = vi.fn((value: CellValue, row: Record<string, CellValue>) =>
      row.total === 0 && value ? 'No code for zero' : null,
    );
    const list = [{ ...fields[0]!, validate }, fields[1]!];
    const model = await create(
      [
        ['a', 1],
        ['b', 2],
      ],
      list,
    );
    validate.mockClear();
    model.setCell(0, 'total', '0');
    expect(validate).toHaveBeenCalledTimes(1);
    expect(model.getIssue(0, 'code')?.message).toBe('No code for zero');
  });

  it('detects again only when the mapping or a format changes', async () => {
    const model = await create([['a', '1.234', 'x']]);
    model.setCell(0, 'code', 'typed');
    await model.configure({ numberFormat: 'dot' }, createTask());
    expect(model.getRow(0).values).toEqual({ code: 'typed', total: 1.234 });
    model.setCell(0, 'total', '7');
    await model.configure({ mapping: { code: 2, total: 1 } }, createTask());
    // The edit of the moved field is dropped; the other one stays.
    expect(model.getRow(0).values).toEqual({ code: 'x', total: 7 });
    expect(model.result().rows).toHaveLength(1);
  });

  it('builds in slices with progress and can be aborted', async () => {
    const rows = Array.from({ length: 2000 }, (_, i) => [`c${i}`, i]);
    const progress: number[] = [];
    const task = createTask(undefined, (value) => progress.push(value));
    await createImportModel(rows, fields, { mapping: { code: 0, total: 1 } }, task);
    expect(progress.length).toBeGreaterThan(20);
    expect(progress.at(-1)).toBe(1);

    const model = await create(rows);
    const controller = new AbortController();
    controller.abort();
    await expect(
      model.configure({ mapping: { code: 1, total: 0 } }, createTask(controller.signal)),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(model.getRow(5).values.code).toBe('c5');
  });
});
