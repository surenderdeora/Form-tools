'use client';

import { useSyncExternalStore } from 'react';

const subscribeNever = () => () => undefined;

/**
 * False during server rendering and hydration, true afterwards. Lets a component render the
 * same markup as the static HTML first and browser-only values after hydration, without a
 * mismatch (pages are prerendered and served through proxy rewrites).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}
