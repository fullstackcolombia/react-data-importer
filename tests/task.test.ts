import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFile } from '../src';
import { createTask } from '../src/core/task';

let now = 0;
let yields = 0;
/** Milliseconds that pass every time the clock is read. */
let tick = 0;

beforeEach(() => {
  now = yields = tick = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += tick));
  vi.stubGlobal('scheduler', { yield: async () => void (yields += 1) });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('cooperative scheduling', () => {
  it('yields only once the 12 ms slice is used up', async () => {
    const task = createTask();
    now += 11;
    await task.checkpoint();
    expect(yields).toBe(0);
    now += 1;
    await task.checkpoint();
    expect(yields).toBe(1);
    await task.checkpoint();
    expect(yields).toBe(1);
  });

  it('notices an abort that happens while yielding', async () => {
    const controller = new AbortController();
    vi.stubGlobal('scheduler', { yield: async () => controller.abort() });
    const task = createTask(controller.signal);
    now += 20;
    await expect(task.checkpoint()).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('is offered between the chunks of a read', async () => {
    tick = 20;
    await parseFile(new Blob(['a;b\n'.repeat(100_000)]), { maxRows: 100_000 });
    // 400 kB are several chunks, read once to check the encoding and once to parse.
    expect(yields).toBeGreaterThan(10);
  });

  it('falls back to MessageChannel', async () => {
    vi.stubGlobal('scheduler', undefined);
    const task = createTask();
    now += 20;
    await expect(task.checkpoint()).resolves.toBeUndefined();
  });
});
