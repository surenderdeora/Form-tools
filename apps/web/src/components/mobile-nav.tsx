'use client';

import { Menu } from 'lucide-react';
import { lazy, Suspense, useState, type ReactNode } from 'react';

const MobileNavSheet = lazy(() => import('./mobile-nav-sheet'));

function preload(): void {
  void import('./mobile-nav-sheet');
}

/** Menu button for phones and tablets; the bottom sheet's code loads on first use. */
export function MobileNav({
  openLabel,
  title,
  closeLabel,
  children,
}: {
  readonly openLabel: string;
  readonly title: string;
  readonly closeLabel: string;
  /** Server-rendered navigation links shown in the sheet. */
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={openLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        onPointerEnter={preload}
        onTouchStart={preload}
        onFocus={preload}
        className="inline-flex size-11 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg lg:hidden"
      >
        <Menu aria-hidden="true" className="size-5" />
      </button>
      {mounted ? (
        <Suspense fallback={null}>
          <MobileNavSheet open={open} onOpenChange={setOpen} title={title} closeLabel={closeLabel}>
            {children}
          </MobileNavSheet>
        </Suspense>
      ) : null}
    </>
  );
}
