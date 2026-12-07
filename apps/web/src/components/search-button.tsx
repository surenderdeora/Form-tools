'use client';

import { Search } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Kbd } from '@formtools/ui/components/kbd';
import { cx } from '@formtools/ui/cx';
import { openPalette, preloadPalette } from '@/lib/palette-events';

const subscribeNever = () => () => undefined;

function isAppleDevice(): boolean {
  return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
}

export interface SearchButtonProps {
  /** /search in the page locale: where the button leads when JavaScript is unavailable. */
  readonly href: string;
  readonly label: string;
  readonly variant: 'header' | 'hero';
}

/** Opens the command palette; without JavaScript it is a plain link to the search page. */
export function SearchButton({ href, label, variant }: SearchButtonProps) {
  const apple = useSyncExternalStore(subscribeNever, isAppleDevice, () => false);
  const shortcut = (
    <span aria-hidden="true" className="ml-auto hidden items-center gap-0.5 sm:inline-flex">
      <Kbd>{apple ? '⌘' : 'Ctrl'}</Kbd>
      <Kbd>K</Kbd>
    </span>
  );
  return (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        openPalette();
      }}
      onPointerEnter={preloadPalette}
      onTouchStart={preloadPalette}
      onFocus={preloadPalette}
      aria-haspopup="dialog"
      aria-keyshortcuts={apple ? 'Meta+K' : 'Control+K'}
      className={cx(
        'inline-flex items-center gap-2 rounded-md text-fg-muted transition-colors hover:text-fg',
        variant === 'header'
          ? 'size-11 justify-center hover:bg-surface-sunken sm:h-10 sm:w-56 sm:justify-start lg:w-44 xl:w-60 sm:border sm:border-border sm:bg-surface-sunken sm:px-3 sm:text-sm'
          : 'h-14 w-full max-w-xl border border-border-strong bg-surface-raised px-4 text-base shadow-sm hover:border-accent',
      )}
    >
      <Search aria-hidden="true" className={variant === 'hero' ? 'size-5' : 'size-5 sm:size-4'} />
      <span className={variant === 'header' ? 'sr-only sm:not-sr-only' : undefined}>{label}</span>
      {shortcut}
    </a>
  );
}
