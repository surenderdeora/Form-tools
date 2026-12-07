import { describe, expect, it, vi } from 'vitest';
import {
  isPaletteShortcut,
  openPalette,
  paletteOpenRequests,
  preloadPalette,
  subscribePaletteRequests,
} from './palette-events';

const palette = vi.hoisted(() => ({ loaded: vi.fn() }));

vi.mock('@/components/command-palette', () => {
  palette.loaded();
  return { default: () => null };
});

const KEY = { key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };

describe('palette events', () => {
  it('recognizes Ctrl+K and ⌘K only', () => {
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true })).toBe(true);
    expect(isPaletteShortcut({ ...KEY, metaKey: true, key: 'K' })).toBe(true);
    expect(isPaletteShortcut(KEY)).toBe(false);
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true, altKey: true })).toBe(false);
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true, key: 'j' })).toBe(false);
  });

  it('counts open requests, including those made before the host subscribed', () => {
    const before = paletteOpenRequests();
    openPalette();
    expect(paletteOpenRequests()).toBe(before + 1);
    const listener = vi.fn();
    const unsubscribe = subscribePaletteRequests(listener);
    openPalette();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(paletteOpenRequests()).toBe(before + 2);
    unsubscribe();
    openPalette();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starts loading the palette code without waiting for it', async () => {
    preloadPalette();
    await vi.dynamicImportSettled();
    expect(palette.loaded).toHaveBeenCalledTimes(1);
  });
});
