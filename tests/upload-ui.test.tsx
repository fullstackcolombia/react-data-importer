// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DataImporterHandle } from '../src';
import { choose, click, CSV, csvFile, setup, title } from './ui-harness';
import { makeXlsx } from './zip-helper';

afterEach(cleanup);

const sheet = (cells: string[][]) =>
  cells
    .map(
      (row) => `<row>${row.map((v) => `<c t="inlineStr"><is><t>${v}</t></is></c>`).join('')}</row>`,
    )
    .join('');

describe('upload', () => {
  it('shows limits and the accepted formats', () => {
    const { input } = setup({ maxRows: 1000, maxFileSize: 2 * 1024 * 1024, accept: ['csv'] });
    expect(screen.getByText('Up to 2 MB and 1,000 rows. Formats: CSV.')).toBeTruthy();
    expect(input.accept).toBe('.csv,.txt');
  });

  it('accepts a dropped file and skips the sheet step when the header is clear', async () => {
    const onStepChange = vi.fn();
    setup({ onStepChange });
    const zone = screen.getByText(/Drag a file here/).parentElement as HTMLElement;
    fireEvent.drop(zone, { dataTransfer: { files: [csvFile(CSV)] } });
    const heading = await title('Match the columns');
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(onStepChange.mock.calls).toEqual([['mapping']]);
    click('Back');
    await title('Choose the data');
  });

  it('reads cells pasted from a spreadsheet', async () => {
    setup();
    const text = 'Name\tEmail\nPérez, Ana\ta@x.co\n';
    fireEvent.paste(screen.getByRole('group', { name: 'Data import' }), {
      clipboardData: { getData: () => text },
    });
    await title('Match the columns');
    expect(screen.getByText('Pérez, Ana')).toBeTruthy();
  });

  it.each([
    ['', 'The file has no data. Check that you chose the right file.'],
    ['%PDF-1.4', 'This file cannot be read. Save it as .xlsx or CSV and try again.'],
  ])('explains what to do and reports the error once (%j)', async (content, message) => {
    const { input, onError } = setup({}, true);
    choose(input, csvFile(content));
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('offers sheets with data and lets the header row be chosen', async () => {
    const file = await makeXlsx(
      {
        sheets: [
          { name: 'Empty', data: '' },
          { name: 'Report', data: sheet([['Report'], ['Name', 'Email'], ['Ana', 'a@x.co']]) },
          { name: 'Other', data: sheet([['Name'], ['Zoe']]) },
        ],
      },
      // jsdom's Blob cannot stream, which deflated entries need.
      { store: true },
    );
    const { input } = setup();
    choose(input, new File([await file.arrayBuffer()], 'two.xlsx'));
    await title('Choose the data');
    const sheets = screen.getByLabelText<HTMLSelectElement>('Sheet');
    expect([...sheets.options].map((o) => o.text)).toEqual(['Report', 'Other']);
    const header = screen.getByLabelText<HTMLSelectElement>('Header row');
    expect(header.value).toBe('1');
    fireEvent.change(header, { target: { value: '' } });
    click('Continue');
    await title('Match the columns');
    expect(screen.getAllByRole('option', { name: 'Column A' }).length).toBeGreaterThan(0);
  });

  it('starts with the file prop, once under StrictMode, and restarts when it changes', async () => {
    const onStepChange = vi.fn();
    const first = csvFile(CSV);
    const { update } = setup({ file: first, onStepChange }, true);
    await title('Match the columns');
    // The effect that reports the step may run after the title is on screen.
    await waitFor(() => expect(onStepChange).toHaveBeenCalledTimes(1));
    update({ file: csvFile('Name,Email\nZed,z@x.co\n'), onStepChange });
    await screen.findByText('Zed');
    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('keeps only the newest of two reads', async () => {
    const { input } = setup();
    choose(input, csvFile('Name,Email\n' + 'old,o@x.co\n'.repeat(40_000)));
    choose(input, csvFile('Name,Email\nnew,n@x.co\n'));
    await screen.findByText('new');
    expect(screen.queryByText('old')).toBeNull();
  });

  it('can stop a read', async () => {
    const { input, onError } = setup();
    choose(input, csvFile('a,b\n'.repeat(40_000)));
    click('Stop');
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Match the columns' })).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('exposes reset, openFileDialog and getStep', async () => {
    const ref = createRef<DataImporterHandle>();
    const { input } = setup({ ref });
    const opened = vi.spyOn(input, 'click');
    act(() => ref.current?.openFileDialog());
    expect(opened).toHaveBeenCalledTimes(1);
    choose(input, csvFile(CSV));
    await title('Match the columns');
    expect(ref.current?.getStep()).toBe('mapping');
    act(() => ref.current?.reset());
    await title('Upload a file');
    expect(ref.current?.getStep()).toBe('upload');
  });

  it('translates, overrides labels and offers the template', async () => {
    const created: Blob[] = [];
    const url = Object.assign(URL, {
      createObjectURL: (blob: Blob) => (created.push(blob), 'blob:x'),
      revokeObjectURL: () => {},
    });
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    setup({ locale: 'es', labels: { uploadTitle: 'Carga tus clientes' }, onCancel: () => {} });
    expect(screen.getByRole('heading', { name: 'Carga tus clientes' })).toBeTruthy();
    click('Descargar plantilla');
    expect(clicked).toHaveBeenCalled();
    expect(created).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    cleanup();
    setup({ template: false, disabled: true });
    expect(screen.queryByRole('button', { name: 'Download template' })).toBeNull();
    await waitFor(() => expect(document.querySelector('fieldset')?.disabled).toBe(true));
    clicked.mockRestore();
    void url;
  });
});
