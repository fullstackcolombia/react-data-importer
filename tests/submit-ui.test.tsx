// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DataImporterHandle, DataImporterProps } from '../src';
import { cell, click, editCell, setup, title, toReview } from './ui-harness';

afterEach(cleanup);

const GOOD = 'Name,Email,Total\nAna,ana@x.co,10\nBob,bob@x.co,"1.234,5"\n';
const importButton = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Import \d|…/ });
const counts = () => document.querySelector('.rdi-counts')?.textContent;

function deferred() {
  let resolve!: () => void;
  let reject!: (cause: Error) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('finishing', () => {
  it('sends converted rows once, however many clicks, and shows the summary', async () => {
    const pending = deferred();
    const view = setup({}, true);
    view.onComplete.mockReturnValue(pending.promise);
    await toReview(view.input, GOOD);
    const button = importButton();
    act(() => {
      button.click();
      button.click();
    });
    expect(view.onComplete).toHaveBeenCalledTimes(1);
    expect(importButton().getAttribute('aria-disabled')).toBe('true');
    expect(view.onComplete.mock.calls[0]?.[0]).toMatchObject({
      rows: [
        { name: 'Ana', email: 'ana@x.co', total: 10 },
        { name: 'Bob', email: 'bob@x.co', total: 1234.5 },
      ],
      rowNumbers: [2, 3],
      skipped: [],
      file: { name: 'people.csv', sheet: null },
      mapping: { name: 0, email: 1, total: 2 },
    });
    await act(async () => pending.resolve());
    await title('Import finished');
    expect(screen.getByText('2 rows imported, 0 skipped.')).toBeTruthy();
    click('Import another file');
    await title('Upload a file');
  });

  it('blocks while there are errors', async () => {
    const view = setup();
    await toReview(view.input);
    expect(importButton().disabled).toBe(true);
    expect(screen.getByText('Fix or delete the rows with errors to import.')).toBeTruthy();
  });

  it('skips invalid rows when asked to', async () => {
    const view = setup({ invalidRows: 'skip' });
    await toReview(view.input);
    await act(async () => importButton().click());
    const result = view.onComplete.mock.calls[0]?.[0];
    expect(result?.rows).toHaveLength(2);
    expect(result?.skipped[0]).toMatchObject({ row: 3, values: { name: 'Bob' } });
    expect(screen.getByText('2 rows imported, 1 skipped.')).toBeTruthy();
  });

  it('does not send without valid rows', async () => {
    const view = setup({ invalidRows: 'skip' });
    await toReview(view.input, 'Name,Email\nA,bad\n');
    expect(importButton().disabled).toBe(true);
    expect(screen.getByText('There are no valid rows to import.')).toBeTruthy();
  });

  it('puts server issues back on their cells until they are edited', async () => {
    const view = setup();
    view.onComplete.mockResolvedValueOnce({
      issues: [
        { row: 3, key: 'email', code: 'server', message: 'Already registered' },
        { row: 99, key: 'email', code: 'server', message: 'Lost row' },
        { row: 2, key: 'nope', code: 'server', message: 'Lost field' },
      ],
    });
    await toReview(view.input, GOOD);
    await act(async () => importButton().click());
    expect(cell(2, 4).getAttribute('aria-invalid')).toBe('true');
    expect(cell(2, 4).textContent).toContain('Already registered');
    expect(screen.getByText('Row 99: Lost row')).toBeTruthy();
    expect(screen.getByText('Row 2: Lost field')).toBeTruthy();
    expect(counts()).toBe('1 valid row, 1 with errors');
    editCell(2, 4, 'other@x.co');
    expect(counts()).toBe('2 valid rows, 0 with errors');
    await act(async () => importButton().click());
    await title('Import finished');
  });

  it('keeps the corrections when sending fails and lets retry', async () => {
    const view = setup();
    view.onComplete.mockRejectedValueOnce(new Error('offline'));
    await toReview(view.input);
    editCell(2, 4, 'b@x.co');
    await act(async () => importButton().click());
    expect(screen.getByRole('alert').textContent).toMatch(/could not be sent/);
    expect(view.onError).toHaveBeenCalledTimes(1);
    expect(view.onError.mock.calls[0]?.[0]).toMatchObject({ code: 'SUBMIT_FAILED' });
    expect(cell(2, 4).textContent).toBe('b@x.co');
    await act(async () => importButton().click());
    await title('Import finished');
  });

  it.each(['reset', 'unmount'])('ignores the answer after a %s', async (how) => {
    const pending = deferred();
    const ref = createRef<DataImporterHandle>();
    const view = setup({ ref });
    view.onComplete.mockReturnValue(pending.promise);
    await toReview(view.input, GOOD);
    act(() => importButton().click());
    const errors = vi.spyOn(console, 'error');
    act(() => (how === 'reset' ? ref.current?.reset() : view.unmount()));
    await act(async () => pending.reject(new Error('late')));
    expect(view.onError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    if (how === 'reset') await title('Upload a file');
    errors.mockRestore();
  });

  it('keeps the row type of the application', () => {
    type Row = { name: string };
    const onComplete: DataImporterProps<Row>['onComplete'] = (result) => {
      const name: string | undefined = result.rows[0]?.name;
      void name;
    };
    expect(onComplete).toBeTypeOf('function');
    fireEvent.focus(window);
  });
});
