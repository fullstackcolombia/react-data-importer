// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImportField } from '../src';
import * as display from '../src/component/display';
import { countsText } from '../src/component/counts';
import { LABELS, plural } from '../src/component/labels';
import { issueMessages } from '../src/component/labels';
import { validateRows } from '../src';
import {
  advance,
  cell,
  choose,
  click,
  CSV,
  csvFile,
  editCell,
  setup,
  title,
  toReview,
} from './ui-harness';

vi.mock('../src/component/display', async (original) => {
  const actual = await original<typeof display>();
  return { ...actual, displayValue: vi.fn(actual.displayValue) };
});

afterEach(cleanup);

const people = (count: number) =>
  'Name,Email,Total\n' +
  Array.from({ length: count }, (_, i) => `P${i},p${i}@x.co,${i}`).join('\n');

const focused = () => document.activeElement as HTMLElement;
const heading = (name: string) => screen.getByRole('heading', { name });

async function review(content = CSV) {
  const view = setup({}, true);
  await toReview(view.input, content);
  return view;
}

const select = (row: number) => fireEvent.click(screen.getByLabelText(`Select row ${row}`));

describe('scrolling', () => {
  it('renders only the rows that come into view', async () => {
    await review(people(500));
    const grid = screen.getByRole('grid');
    const render = vi.mocked(display.displayValue);
    const scrollTo = (top: number) => {
      grid.scrollTop = top;
      fireEvent.scroll(grid);
    };
    scrollTo(36 * 100);
    render.mockClear();
    scrollTo(36 * 101);
    // One new row of three fields, twice under StrictMode.
    expect(render.mock.calls.length).toBeGreaterThan(0);
    expect(render.mock.calls.length).toBeLessThanOrEqual(6);
    render.mockClear();
    scrollTo(36 * 101 + 10);
    expect(render).not.toHaveBeenCalled();
  });
});

describe('the focused cell is the edited cell', () => {
  it('follows a focus given by script before Enter', async () => {
    await review();
    act(() => cell(1, 3).focus());
    act(() => cell(2, 4).focus());
    expect(cell(2, 4).tabIndex).toBe(0);
    fireEvent.keyDown(focused(), { key: 'Enter' });
    const editor = cell(2, 4).querySelector('input') as HTMLInputElement;
    expect(editor.value).toBe('bad');
    expect(cell(1, 3).querySelector('input')).toBeNull();
  });

  it('takes the cell from the key event, not from the remembered one', async () => {
    await review();
    act(() => cell(1, 3).focus());
    fireEvent.keyDown(cell(2, 3), { key: 'F2' });
    expect(cell(2, 3).querySelector('input')).not.toBeNull();
    expect(cell(1, 3).querySelector('input')).toBeNull();
  });
});

describe('focus is never lost', () => {
  it('goes to the row that replaces the deleted ones, or to the title', async () => {
    await review();
    select(3);
    click('Delete 1 row');
    click('Delete');
    expect(screen.queryByText('Bob')).toBeNull();
    expect(focused().closest('.rdi-grid')).not.toBeNull();
    fireEvent.click(screen.getByLabelText('Select all rows shown'));
    click('Delete 2 rows');
    click('Delete');
    expect(focused()).toBe(heading('Review the data'));
  });

  it('returns to the delete button after keeping the rows', async () => {
    await review();
    select(2);
    click('Delete 1 row');
    click('Keep them');
    expect(focused().textContent).toBe('Delete 1 row');
  });

  it('stays on next error when there is none left', async () => {
    await review();
    const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Next error' });
    next.focus();
    editCell(2, 4, 'bo@x.co');
    await waitFor(() => expect(next.getAttribute('aria-disabled')).toBe('true'));
    act(() => next.focus());
    fireEvent.click(next);
    expect(next.disabled).toBe(false);
    expect(focused()).toBe(next);
  });

  it('goes to choose file after stopping a reading', async () => {
    const view = setup({}, true);
    choose(view.input, csvFile(people(20_000)));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(focused().textContent).toBe('Choose file');
  });

  it('goes to the upload title after "Import another file"', async () => {
    await review('Name,Email\nAna,ana@x.co\n');
    click('Import 1 row');
    fireEvent.click(await screen.findByRole('button', { name: 'Import another file' }));
    await title('Upload a file');
    await waitFor(() => expect(focused()).toBe(heading('Upload a file')));
  });

  it('focuses the title in the same commit that shows it, never later', async () => {
    const view = setup({}, true);
    const seen: boolean[] = [];
    const observer = new MutationObserver(() => {
      const shown = screen.queryByRole('heading', { name: 'Match the columns' });
      if (shown) seen.push(document.activeElement === shown);
    });
    observer.observe(view.container, { childList: true, subtree: true });
    choose(view.input, csvFile(CSV));
    await title('Match the columns');
    observer.disconnect();
    expect(seen[0]).toBe(true);
  });

  it('keeps the filter checkbox focused', async () => {
    await review();
    const filter = screen.getByLabelText('Only rows with errors');
    filter.focus();
    fireEvent.click(filter);
    expect(focused()).toBe(filter);
  });
});

describe('plurals and thousands', () => {
  it('writes one and many in both languages', () => {
    expect(countsText(LABELS.es, 'es', 1, 0)).toBe('1 fila válida, 0 con error');
    expect(countsText(LABELS.es, 'es', 49990, 10)).toBe('49.990 filas válidas, 10 con error');
    expect(countsText(LABELS.en, 'en', 49990, 1)).toBe('49,990 valid rows, 1 with errors');
    expect(plural(LABELS.es, 'es', 'importRows', 1)).toBe('Importar 1 fila');
    expect(plural(LABELS.es, 'es', 'importRows', 1000)).toBe('Importar 1.000 filas');
    expect(plural(LABELS.en, 'en', 'importedRows', 1)).toBe('1 row imported');
    expect(plural(LABELS.es, 'es', 'skippedNote', 1)).toBe('Se omitirá 1 fila con error.');
  });

  it('lets the host replace each form', async () => {
    const view = setup({ labels: { importRowsOne: 'Send {count}' } });
    await toReview(view.input, 'Name,Email\nAna,ana@x.co\n');
    expect(screen.getByRole('button', { name: 'Send 1' })).toBeTruthy();
  });

  it('shows the singular in the summary', async () => {
    await review('Name,Email\nAna,ana@x.co\n');
    click('Import 1 row');
    expect(await screen.findByText('1 row imported, 0 skipped.')).toBeTruthy();
  });
});

describe('field names are not repeated', () => {
  const fields: ImportField[] = [{ key: 'nit', label: 'NIT', unique: true }];

  it('keeps the name in the message and not before it', async () => {
    const result = validateRows(
      [['1'], ['1']],
      fields,
      { nit: 0 },
      { messages: issueMessages(LABELS.es) },
    );
    const issue = result.issues[0]!;
    expect(issue.message).toContain('NIT');
    expect(LABELS.es.cellError).toBe('Fila {row}: {message}');
  });

  it('names the row once next to the errors', async () => {
    await review();
    click('Next error');
    expect(screen.getByText('Row 3: Email must be a valid email address.')).toBeTruthy();
  });

  it('asks the advance button only after reading the columns', async () => {
    const view = setup({ fields: [{ key: 'total', label: 'Total', type: 'number' }] });
    choose(view.input, csvFile('Total\n"1,234"\n'));
    await title('Match the columns');
    await advance();
    await title('Review the data');
  });
});
