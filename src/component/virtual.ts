/**
 * Window of fixed height rows (RD-11). Browsers cap the height of an element (about 17 million
 * pixels in Firefox), so past a limit the scroll position is scaled instead of growing.
 */

export const MAX_SPACER = 10_000_000;
const OVERSCAN = 6;

export interface Geometry {
  rowHeight: number;
  /** Visible height of the rows area. */
  viewport: number;
  count: number;
}

export interface VirtualWindow {
  start: number;
  end: number;
  /** Height of the scrollable area. */
  height: number;
  /** Position of a row inside that area. */
  top(index: number): number;
}

/** Used where nothing can be measured. */
const FALLBACK_HEIGHT = 440;

/** Visible height of the rows, below the fixed header. */
export const viewportOf = (box: HTMLElement, rowHeight: number) =>
  (box.clientHeight || FALLBACK_HEIGHT) - rowHeight;

/** Scrolls the table just enough to show a row. */
export function revealRow(box: HTMLElement, rowHeight: number, count: number, row: number) {
  const geometry = { rowHeight, viewport: viewportOf(box, rowHeight), count };
  box.scrollTop = scrollToShow(geometry, box.scrollTop, row);
}

const spacer = ({ rowHeight, count }: Geometry) => Math.min(rowHeight * count, MAX_SPACER);

/** Rows that fit, in fractions, and the last index that can be at the top. */
function scale(geometry: Geometry) {
  const { rowHeight, viewport, count } = geometry;
  const visible = viewport / rowHeight;
  return {
    visible,
    lastTop: Math.max(0, count - visible),
    range: Math.max(1, spacer(geometry) - viewport),
  };
}

const isScaled = ({ rowHeight, count }: Geometry) => rowHeight * count > MAX_SPACER;

/** Index, with decimals, of the row at the top edge. */
export function firstVisible(geometry: Geometry, scrollTop: number): number {
  if (!isScaled(geometry)) return scrollTop / geometry.rowHeight;
  const { lastTop, range } = scale(geometry);
  return Math.min(1, scrollTop / range) * lastTop;
}

export function virtualWindow(geometry: Geometry, scrollTop: number): VirtualWindow {
  const { rowHeight, count } = geometry;
  const first = firstVisible(geometry, scrollTop);
  const start = Math.max(0, Math.floor(first) - OVERSCAN);
  const end = Math.min(count, Math.ceil(first + scale(geometry).visible) + OVERSCAN);
  const height = spacer(geometry);
  const top = (index: number) => {
    if (!isScaled(geometry)) return index * rowHeight;
    const position = scrollTop + (index - first) * rowHeight;
    // A pinned row far from the window must not stretch the scrollable area.
    return Math.min(Math.max(0, position), height - rowHeight);
  };
  return { start, end, height, top };
}

/** @returns The scroll position that shows the row, or the current one if it is already visible. */
export function scrollToShow(geometry: Geometry, scrollTop: number, index: number): number {
  const first = firstVisible(geometry, scrollTop);
  const { visible, lastTop, range } = scale(geometry);
  let target: number;
  if (index < first) target = index;
  else if (index + 1 > first + visible) target = Math.min(lastTop, index + 1 - visible);
  else return scrollTop;
  if (!isScaled(geometry)) return target * geometry.rowHeight;
  return lastTop === 0 ? 0 : (target / lastTop) * range;
}
