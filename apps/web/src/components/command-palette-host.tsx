'use client';

import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import {
  isPaletteShortcut,
  openPalette,
  paletteOpenRequests,
  subscribePaletteRequests,
} from '@/lib/palette-events';
import type { SearchEntry } from '@/lib/search';
import type { PaletteLabels } from './command-palette';

const CommandPalette = lazy(() => import('./command-palette'));

/** No request can exist while the page is rendered on the server or hydrated. */
const NO_REQUESTS = () => 0;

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
  const requests = useSyncExternalStore(subscribePaletteRequests, paletteOpenRequests, NO_REQUESTS);
  // Open while the latest request is newer than the last close.
  const [closedAt, setClosedAt] = useState(0);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPaletteShortcut(event)) return;
      event.preventDefault();
      openPalette();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (requests === 0) return null;
  return (
    <Suspense fallback={null}>
      <CommandPalette
        open={requests > closedAt}
        onOpenChange={(open) => {
          if (!open) setClosedAt(requests);
        }}
        entries={entries}
        labels={labels}
      />
    </Suspense>
  );
}
