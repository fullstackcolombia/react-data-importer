import { useEffect, useRef } from 'react';

/** A ref that always holds the last rendered value, for callbacks that outlive a render. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
