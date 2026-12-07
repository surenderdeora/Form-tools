'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Sheet, SheetContent } from '@formtools/ui/components/sheet';

/**
 * Bottom sheet with the site navigation. It closes when a link inside it is followed (keyboard
 * activation of a link fires `click` too), including a link to the current page.
 */
export default function MobileNavSheet({
  open,
  onOpenChange,
  title,
  closeLabel,
  children,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly closeLabel: string;
  readonly children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const content = contentRef.current;
    if (!open || content === null) return undefined;
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a') !== null) {
        onOpenChange(false);
      }
    };
    content.addEventListener('click', onClick);
    return () => {
      content.removeEventListener('click', onClick);
    };
  }, [open, onOpenChange]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title={title} closeLabel={closeLabel}>
        <div ref={contentRef}>{children}</div>
      </SheetContent>
    </Sheet>
  );
}
