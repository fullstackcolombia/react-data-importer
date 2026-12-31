/** Rows are taller for touch, to give 44 px targets (RD-14). */
import { useSyncExternalStore } from 'react';

const QUERY = '(pointer: coarse)';
const FINE = 36;
const COARSE = 44;

const media = () => (typeof matchMedia === 'undefined' ? null : matchMedia(QUERY));

function subscribe(onChange: () => void) {
  const list = media();
  list?.addEventListener('change', onChange);
  return () => list?.removeEventListener('change', onChange);
}

export function useRowHeight(): number {
  return useSyncExternalStore(
    subscribe,
    () => (media()?.matches ? COARSE : FINE),
    () => FINE,
  );
}
