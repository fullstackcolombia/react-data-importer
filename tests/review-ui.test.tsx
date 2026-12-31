// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_SPACER, scrollToShow, virtualWindow } from '../src/component/virtual';
import { cell, click, editCell, setup, title, toReview } from './ui-harness';

afterEach(cleanup);

const grid = () => screen.getByRole('grid');
const counts = () => document.querySelector('.rdi-counts')?.textContent;
const press = (key: string, options = {}) =>
  fireEvent.keyDown(document.activeElement as Element, { key, ...options });
const big = (rows: number) =>
  'Name,Email,Total\n' + Array.from({ length: rows }, (_, i) => `n${i},a@x.co,${i}`).join('\n');

// Columns: 1 selection, 2 row number, 3 Name, 4 Email, 5 Total.
describe('review table', () => {
  it('shows file row numbers and errors beyond colour', async () => {
    await toReview(setup().input);
    expect(cell(1, 2).textContent).toBe('2');
    const bad = cell(2, 4);
    expect(bad.getAttribute('aria-invalid')).toBe('true');
    const description = document.getElementById(bad.getAttribute('aria-describedby') as string);
    expect(description?.textContent).toBe('Email must be a valid email address.');
    expect(within(bad).getByText('!')).toBeTruthy();
    expect(counts()).toBe('2 valid rows, 1 with errors');
  });

  it('keeps a corrected row in the filtered list until the filter is toggled', async () => {
    await toReview(setup().input);
    fireEvent.click(screen.getByLabelText('Only rows with errors'));
    expect(grid().getAttribute('aria-rowcount')).toBe('2');
    editCell(1, 4, 'bob@x.co');
    expect(counts()).toBe('3 valid rows, 0 with errors');
    expect(cell(1, 4).textContent).toBe('bob@x.co');
    expect(grid().getAttribute('aria-rowcount')).toBe('2');
    fireEvent.click(screen.getByLabelText('Only rows with errors'));
    fireEvent.click(screen.getByLabelText('Only rows with errors'));
    expect(screen.getByText('There are no rows to show.')).toBeTruthy();
  });

  it('works with the keyboard', async () => {
    await toReview(setup().input);
    const tabbable = () => grid().querySelectorAll('.rdi-cell[tabindex="0"]');
    expect(tabbable()).toHaveLength(1);
    (tabbable()[0] as HTMLElement).focus();
    press('ArrowDown');
    press('ArrowRight');
    expect(document.activeElement).toBe(cell(2, 4));
    press('Enter');
    const editor = () => document.activeElement as HTMLInputElement;
    expect(editor().getAttribute('aria-label')).toBe('Email, row 3');
    fireEvent.change(editor(), { target: { value: 'zzz' } });
    press('Escape');
    expect(document.activeElement).toBe(cell(2, 4));
    expect(cell(2, 4).textContent).toContain('bad');
    press('F2');
    fireEvent.change(editor(), { target: { value: 'b@x.co' } });
    press('Enter');
    expect(document.activeElement).toBe(cell(2, 4));
    expect(cell(2, 4).getAttribute('aria-invalid')).toBeNull();
    press('End', { ctrlKey: true });
    expect(document.activeElement).toBe(cell(3, 5));
    press('Home', { ctrlKey: true });
    press(' ');
    expect(screen.getByRole('button', { name: 'Delete 1 row' })).toBeTruthy();
    expect(tabbable()).toHaveLength(1);
  });

  it('returns focus to the cell before Tab leaves, and ignores keys of checkboxes', async () => {
    await toReview(setup().input);
    fireEvent.doubleClick(cell(1, 3));
    const editor = screen.getByLabelText<HTMLInputElement>('Name, row 2');
    fireEvent.click(editor);
    expect(document.activeElement).toBe(editor);
    fireEvent.change(editor, { target: { value: 'Zed' } });
    fireEvent.keyDown(editor, { key: 'Tab' });
    expect(document.activeElement).toBe(cell(1, 3));
    expect(cell(1, 3).textContent).toBe('Zed');
    const all = screen.getByLabelText('Select all rows shown');
    expect(fireEvent.keyDown(all, { key: ' ' })).toBe(true);
  });

  it('jumps to the next error', async () => {
    await toReview(setup().input, 'Name,Email,Total\nA,a@x.co,x\nB,bad,1\n');
    click('Next error');
    expect(document.activeElement).toBe(cell(1, 5));
    click('Next error');
    expect(document.activeElement).toBe(cell(2, 4));
    click('Next error');
    expect(document.activeElement).toBe(cell(1, 5));
  });

  it('deletes selected rows after confirming', async () => {
    await toReview(setup().input);
    fireEvent.click(screen.getByLabelText('Select row 3'));
    click('Delete 1 row');
    click('Delete');
    expect(counts()).toBe('2 valid rows, 0 with errors');
    expect(screen.queryByText('Bob')).toBeNull();
  });

  it('virtualises rows and keeps the text of a cell scrolled away', async () => {
    await toReview(setup().input, big(2000));
    expect(grid().querySelectorAll('.rdi-rows [role="row"]').length).toBeLessThan(40);
    fireEvent.doubleClick(cell(1, 3));
    const editor = () => screen.getByLabelText<HTMLInputElement>('Name, row 2');
    fireEvent.change(editor(), { target: { value: 'typed' } });
    fireEvent.scroll(grid(), { target: { scrollTop: 30_000 } });
    expect(editor().value).toBe('typed');
    fireEvent.keyDown(editor(), { key: 'Enter' });
    fireEvent.scroll(grid(), { target: { scrollTop: 0 } });
    expect(screen.getByText('typed')).toBeTruthy();
  });

  it('edits booleans and choices with a list', async () => {
    const view = setup({
      fields: [
        { key: 'name', label: 'Name' },
        { key: 'ok', label: 'Ok', type: 'boolean' },
      ],
    });
    await toReview(view.input, 'Name,Ok\nA,maybe\n');
    fireEvent.doubleClick(cell(1, 4));
    const list = screen.getByLabelText<HTMLSelectElement>('Ok, row 2');
    expect([...list.options].map((o) => o.text)).toEqual(['(empty)', 'maybe', 'Yes', 'No']);
    fireEvent.change(list, { target: { value: 'true' } });
    fireEvent.blur(list);
    expect(cell(1, 4).textContent).toBe('Yes');
  });

  it('keeps corrections when going back without changes', async () => {
    await toReview(setup().input);
    editCell(2, 4, 'b@x.co');
    click('Back');
    await title('Match the columns');
    click('Continue');
    await title('Review the data');
    expect(counts()).toBe('3 valid rows, 0 with errors');
  });

  it('translates cell issues and downloads the rows with errors', async () => {
    const created: Blob[] = [];
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => (created.push(blob), 'blob:x'),
      revokeObjectURL: () => {},
    });
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const view = setup({ locale: 'es' });
    fireEvent.change(view.input, {
      target: { files: [new File(['Name,Email\nA,bad\n'], 'a.csv')] },
    });
    await title('Relaciona las columnas');
    click('Continuar');
    await title('Revisa los datos');
    expect(screen.getByText('Email debe ser un correo válido.')).toBeTruthy();
    click('Descargar filas con error');
    expect(created).toHaveLength(1);
    clicked.mockRestore();
  });
});

describe('virtual window', () => {
  it('stays under the height browsers allow', () => {
    const geometry = { rowHeight: 44, viewport: 400, count: 1_000_000 };
    const end = virtualWindow(geometry, MAX_SPACER - 400);
    expect(end.height).toBe(MAX_SPACER);
    expect(end.end).toBe(1_000_000);
    expect(end.top(999_999)).toBeCloseTo(MAX_SPACER - 44, -1);
    const target = scrollToShow(geometry, 0, 500_000);
    const middle = virtualWindow(geometry, target);
    expect(middle.start).toBeLessThan(500_000);
    expect(middle.end).toBeGreaterThan(500_000);
  });

  it('places rows exactly when small', () => {
    const geometry = { rowHeight: 36, viewport: 360, count: 100 };
    expect(virtualWindow(geometry, 360).top(10)).toBe(360);
    expect(scrollToShow(geometry, 0, 5)).toBe(0);
    expect(scrollToShow(geometry, 0, 20)).toBe(396);
    expect(scrollToShow(geometry, 396, 2)).toBe(72);
  });
});
