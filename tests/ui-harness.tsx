/** Shared helpers of the component tests. */
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, type Ref } from 'react';
import { expect, vi } from 'vitest';
import { DataImporter } from '../src';
import type { DataImporterHandle, DataImporterProps, ImportField } from '../src';

// Generous on purpose: the suite must not depend on how busy the machine is.
configure({ asyncUtilTimeout: 10_000 });

export const fields: ImportField[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'total', label: 'Total', type: 'number' },
];

export const CSV = 'Name,Email,Total\nAna,ana@x.co,10\nBob,bad,20\nCarl,carl@x.co,30\n';

export type Props = Partial<DataImporterProps> & { ref?: Ref<DataImporterHandle> };

export function setup(props: Props = {}, strict = false) {
  const onComplete = vi.fn<DataImporterProps['onComplete']>();
  const onError = vi.fn();
  const element = (extra: Props) => {
    const tree = (
      <DataImporter fields={fields} onComplete={onComplete} onError={onError} {...extra} />
    );
    return strict ? <StrictMode>{tree}</StrictMode> : tree;
  };
  const view = render(element(props));
  return {
    ...view,
    onComplete,
    onError,
    update: (next: Props) => view.rerender(element(next)),
    input: view.container.querySelector('[data-rdi-input]') as HTMLInputElement,
  };
}

export const csvFile = (content: string, name = 'people.csv') => new File([content], name);

export const choose = (input: HTMLInputElement, file: File) =>
  fireEvent.change(input, { target: { files: [file] } });

export const title = (name: string) => screen.findByRole('heading', { name });

export const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

/** Continues once the mapping step has read the columns. */
export async function advance(name = 'Continue') {
  const button = screen.getByRole('button', { name });
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('false'));
  fireEvent.click(button);
}

/** Uploads a file with a clear header and walks to the review step. */
export async function toReview(input: HTMLInputElement, content = CSV) {
  choose(input, csvFile(content));
  await title('Match the columns');
  await advance();
  await title('Review the data');
}

export const cell = (row: number, column: number) =>
  document.querySelector(
    `[role="row"][aria-rowindex="${row + 1}"] [aria-colindex="${column}"]`,
  ) as HTMLElement;

/** Types a new value in a cell of the table and confirms it. */
export function editCell(row: number, column: number, value: string) {
  fireEvent.doubleClick(cell(row, column));
  const editor = cell(row, column).querySelector('input, select') as HTMLElement;
  fireEvent.change(editor, { target: { value } });
  fireEvent.keyDown(editor, { key: 'Enter' });
}
