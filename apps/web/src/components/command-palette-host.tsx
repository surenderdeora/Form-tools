'use client';

import { lazy, Suspense, useEffect, useState } from 'react';
import { isPaletteShortcut, OPEN_PALETTE_EVENT } from '@/lib/palette-events';
import type { SearchEntry } from '@/lib/search';
import type { PaletteLabels } from './command-palette';

const CommandPalette = lazy(() => import('./command-palette'));

/**
 * Listens for Ctrl/⌘+K and for search buttons, and mounts the palette code on first use so it
 * never weighs on the initial page load.
 */
export function CommandPaletteHost({
  entries,
  labels,
}: {
  readonly entries: readonly SearchEntry[];
  readonly labels: PaletteLabels;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const show = () => {
      setMounted(true);
      setOpen(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPaletteShortcut(event)) return;
      event.preventDefault();
      show();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_PALETTE_EVENT, show);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_PALETTE_EVENT, show);
    };
  }, []);

  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <CommandPalette open={open} onOpenChange={setOpen} entries={entries} labels={labels} />
    </Suspense>
  );
}
