/** Where the keys of the ARIA grid pattern move the active cell (RD-13). */

export interface Position {
  row: number;
  col: number;
}

export interface Bounds {
  rows: number;
  cols: number;
  page: number;
}

/** @returns The new position, or `null` if the key does not move. */
export function movePosition(
  key: string,
  ctrl: boolean,
  { row, col }: Position,
  { rows, cols, page }: Bounds,
): Position | null {
  const clamp = (value: number, size: number) => Math.min(Math.max(0, value), size - 1);
  const to = (nextRow: number, nextCol: number) => ({
    row: clamp(nextRow, rows),
    col: clamp(nextCol, cols),
  });
  switch (key) {
    case 'ArrowUp':
      return to(row - 1, col);
    case 'ArrowDown':
      return to(row + 1, col);
    case 'ArrowLeft':
      return to(row, col - 1);
    case 'ArrowRight':
      return to(row, col + 1);
    case 'PageUp':
      return to(row - page, col);
    case 'PageDown':
      return to(row + page, col);
    case 'Home':
      return to(ctrl ? 0 : row, 0);
    case 'End':
      return to(ctrl ? rows - 1 : row, cols - 1);
    default:
      return null;
  }
}
