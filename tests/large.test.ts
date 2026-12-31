import { beforeAll, describe, expect, it } from 'vitest';
import { parseFile, type ParseOptions } from '../src';
import { largeCsv, largeSheetData, LARGE_ROWS } from './large-data';
import { sheetXlsx } from './zip-helper';

const files: Record<string, Blob> = {};

beforeAll(async () => {
  files.csv = new Blob([largeCsv()]);
  files.xlsx = await sheetXlsx(largeSheetData());
});

describe.each(['csv', 'xlsx'])('large %s files', (kind) => {
  it('reads 50 000 × 10 with increasing progress', async () => {
    const progress: number[] = [];
    const result = await parseFile(files[kind] as Blob, {
      onProgress: (value) => progress.push(value),
    });
    expect(result.sheets[0]?.rows).toHaveLength(LARGE_ROWS + 1);
    expect(result.sheets[0]?.rows.at(-1)?.[0]).toBe(`valor ${LARGE_ROWS}-0`);
    expect(progress.at(-1)).toBe(1);
    expect(progress.length).toBeGreaterThan(10);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
  });

  it('stops when aborted halfway', async () => {
    const controller = new AbortController();
    let calls = 0;
    const options: ParseOptions = {
      signal: controller.signal,
      onProgress: () => {
        calls += 1;
        controller.abort();
      },
    };
    await expect(parseFile(files[kind] as Blob, options)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(calls).toBe(1);
  });
});

it('does not start when already aborted', async () => {
  await expect(parseFile(new Blob(['a']), { signal: AbortSignal.abort() })).rejects.toMatchObject({
    name: 'AbortError',
  });
});
