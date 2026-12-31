/** Reports step changes and moves focus to the new step's title (RD-09, RD-13). */
import { useEffect, useRef, type RefObject } from 'react';
import { useBrowserLayoutEffect } from './useBrowserLayoutEffect';
import type { ImportStep } from '../types';
import { useLatest } from './useLatest';

export function useStepEffects(
  step: ImportStep,
  root: RefObject<HTMLElement | null>,
  onStepChange?: (step: ImportStep) => void,
) {
  /** Compared by value, so StrictMode's repeated effects do nothing. */
  const focused = useRef(step);
  const reported = useRef(step);
  const callback = useLatest(onStepChange);

  // Before the step is painted: a later focus could take it away from a user already there.
  useBrowserLayoutEffect(() => {
    if (focused.current === step) return;
    focused.current = step;
    root.current?.querySelector<HTMLElement>('[data-rdi-title]')?.focus();
  }, [step, root]);

  useEffect(() => {
    if (reported.current === step) return;
    reported.current = step;
    callback.current?.(step);
  }, [step, callback]);
}
