import { useEffect, useRef } from "react";

/**
 * Returns a stable function that delays invoking `callback` until `delayMs`
 * has passed since the last call — the mechanism behind autosave (spec's
 * "no manual save button" design, consistent with Phase 2's project autosave).
 */
export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs: number
): (...args: Args) => void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timeoutRef.current), []);

  return (...args: Args) => {
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => callbackRef.current(...args), delayMs);
  };
}
