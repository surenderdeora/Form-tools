import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isPaletteShortcut,
  OPEN_PALETTE_EVENT,
  openPalette,
  preloadPalette,
} from './palette-events';

const palette = vi.hoisted(() => ({ loaded: vi.fn() }));

vi.mock('@/components/command-palette', () => {
  palette.loaded();
  return { default: () => null };
});

const KEY = { key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('palette events', () => {
  it('recognizes Ctrl+K and ⌘K only', () => {
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true })).toBe(true);
    expect(isPaletteShortcut({ ...KEY, metaKey: true, key: 'K' })).toBe(true);
    expect(isPaletteShortcut(KEY)).toBe(false);
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true, altKey: true })).toBe(false);
    expect(isPaletteShortcut({ ...KEY, ctrlKey: true, key: 'j' })).toBe(false);
  });

  it('asks the page-wide palette host to open', () => {
    const target = new EventTarget();
    const listener = vi.fn();
    target.addEventListener(OPEN_PALETTE_EVENT, listener);
    vi.stubGlobal('window', target);
    openPalette();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starts loading the palette code without waiting for it', async () => {
    preloadPalette();
    await vi.dynamicImportSettled();
    expect(palette.loaded).toHaveBeenCalledTimes(1);
  });
});
