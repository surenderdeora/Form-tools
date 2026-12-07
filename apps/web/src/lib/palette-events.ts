/**
 * The command palette is one lazily loaded dialog for the whole page; search buttons anywhere
 * ask it to open through this small store instead of each mounting their own copy. Requests are
 * counted rather than sent as events, so a tap that arrives before the palette host subscribes
 * (right after hydration on a slow phone) is not lost: the host reads the count when it does.
 */
let openRequests = 0;
const listeners = new Set<() => void>();

export function openPalette(): void {
  openRequests += 1;
  for (const listener of listeners) listener();
}

/** How many times the palette was asked to open (a `useSyncExternalStore` snapshot). */
export function paletteOpenRequests(): number {
  return openRequests;
}

export function subscribePaletteRequests(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Starts downloading the palette code early (hover, focus, touch) so opening feels instant. */
export function preloadPalette(): void {
  void import('@/components/command-palette');
}

/** Ctrl+K, or ⌘K on Apple keyboards. */
export function isPaletteShortcut(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'k'
  );
}
