// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImportField } from '../src';
import { choose, click, CSV, csvFile, setup, title } from './ui-harness';

afterEach(cleanup);

const select = (name: string) => screen.getByLabelText<HTMLSelectElement>(name);
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const next = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Continue' });

async function open(props: Parameters<typeof setup>[0] = {}, content = CSV) {
  const view = setup(props);
  choose(view.input, csvFile(content));
  await title('Match the columns');
  return view;
}

describe('mapping', () => {
  it('shows the suggestion with three real values', async () => {
    await open();
    expect(['Name', 'Email', 'Total'].map((n) => select(n).value)).toEqual(['0', '1', '2']);
    expect(screen.getByText('Carl')).toBeTruthy();
  });

  it('frees a column taken by another field and explains what is missing', async () => {
    await open();
    pick('Email', '0');
    expect(select('Name').value).toBe('');
    expect(screen.getByText('Choose a column for: Name.')).toBeTruthy();
    expect(next().getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps the choice when going back and forth', async () => {
    await open();
    pick('Total', '');
    click('Back');
    await title('Choose the data');
    click('Continue');
    await title('Match the columns');
    expect(select('Total').value).toBe('');
  });

  it('honours defaultMapping and reports changes', async () => {
    const onMappingChange = vi.fn();
    await open({ defaultMapping: { total: 1 }, onMappingChange });
    expect(select('Total').value).toBe('1');
    expect(select('Email').value).toBe('');
    pick('Email', '2');
    expect(onMappingChange).toHaveBeenLastCalledWith({ name: 0, email: 2, total: 1 });
  });

  it('does not change a controlled mapping by itself', async () => {
    const onMappingChange = vi.fn();
    const mapping = { name: 2 };
    const { update } = await open({ mapping, onMappingChange });
    pick('Name', '0');
    expect(onMappingChange).toHaveBeenCalledWith({ name: 0, email: null, total: null });
    expect(select('Name').value).toBe('2');
    update({ mapping: { name: 0 }, onMappingChange });
    expect(select('Name').value).toBe('0');
  });

  it('asks to check ambiguous numbers and dates', async () => {
    const list: ImportField[] = [
      { key: 'total', label: 'Total', type: 'number' },
      { key: 'date', label: 'Date', type: 'date' },
    ];
    await open({ fields: list }, 'Total,Date\n"1,234",03/04/2026\n');
    expect(await screen.findByText(/“1,234” will be read as 1234\./)).toBeTruthy();
    expect(screen.getByText(/“03\/04\/2026” will be read as Apr 3, 2026\./)).toBeTruthy();
    pick('Date order', 'mdy');
    expect(screen.queryByText(/“03\/04\/2026”/)).toBeNull();
    pick('Decimal separator', 'comma');
    expect(screen.queryByText(/will be read/)).toBeNull();
  });
});
