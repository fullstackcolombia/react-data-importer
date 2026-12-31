/** The cell an event comes from: the DOM is the truth about where the user is (RD-13). */

export function cellOf(target: EventTarget): { id: number; col: number } | null {
  if (!(target instanceof Element)) return null;
  const cell = target.closest<HTMLElement>('[data-col]');
  const row = cell?.closest<HTMLElement>('[data-id]');
  if (!cell || !row) return null;
  return { id: Number(row.dataset.id), col: Number(cell.dataset.col) };
}
