/**
 * The command palette is one lazily loaded dialog for the whole page; search buttons anywhere
 * open it through this window event instead of each mounting their own copy.
 */
export const OPEN_PALETTE_EVENT = 'open-command-palette';

export function openPalette(): void {
  window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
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
