'use client';

import { Dialog as Primitive } from 'radix-ui';
import { X } from 'lucide-react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from '../cx';

export const Sheet = Primitive.Root;
export const SheetTrigger = Primitive.Trigger;
export const SheetClose = Primitive.Close;

export interface SheetContentProps extends ComponentPropsWithRef<typeof Primitive.Content> {
  readonly title: string;
  readonly closeLabel: string;
  readonly children: ReactNode;
}

/** Bottom sheet for phones: within thumb reach, focus trapped, closes on Escape or overlay tap. */
export function SheetContent({
  title,
  closeLabel,
  className,
  children,
  ...props
}: SheetContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-50 bg-overlay animate-fade-in" />
      <Primitive.Content
        aria-describedby={undefined}
        className={cx(
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-xl border-t border-border bg-surface-raised pb-[env(safe-area-inset-bottom)] shadow-lg animate-slide-up focus:outline-none',
          className,
        )}
        {...props}
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border" />
        <div className="flex items-center justify-between px-4 pt-1 pb-2">
          <Primitive.Title className="text-base font-semibold">{title}</Primitive.Title>
          <Primitive.Close
            className="inline-flex size-11 items-center justify-center rounded-md text-fg-muted hover:bg-surface-sunken hover:text-fg"
            aria-label={closeLabel}
          >
            <X aria-hidden="true" className="size-5" />
          </Primitive.Close>
        </div>
        <div className="overflow-y-auto overscroll-contain px-2 pb-4">{children}</div>
      </Primitive.Content>
    </Primitive.Portal>
  );
}
