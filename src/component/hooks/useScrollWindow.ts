/**
 * Which rows fall in the visible part of the table (RD-11). Its state changes once per row
 * scrolled, not once per pixel, and only the table renders because of it.
 */
import { useEffect, useState, type RefObject, type UIEvent } from 'react';
import { MAX_SPACER, viewportOf, virtualWindow } from '../virtual';

export function useScrollWindow(
  box: RefObject<HTMLDivElement | null>,
  rowHeight: number,
  count: number,
) {
  const [offset, setOffset] = useState(0);
  const [viewport, setViewport] = useState(400);

  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setViewport(viewportOf(element, rowHeight)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [box, rowHeight]);

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const top = event.currentTarget.scrollTop;
    // Past the height limit positions depend on the exact offset.
    const exact = rowHeight * count > MAX_SPACER;
    setOffset(exact ? top : Math.floor(top / rowHeight) * rowHeight);
  };

  // A list that just shrank is shorter than the last offset seen.
  const clamped = Math.min(offset, Math.max(0, rowHeight * count - viewport));
  return { onScroll, window: virtualWindow({ rowHeight, viewport, count }, clamped) };
}
