import { useEffect, useLayoutEffect } from 'react';

/** `useLayoutEffect` in the browser. React 18 logs a warning when it is used on the server. */
export const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
