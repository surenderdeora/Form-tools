'use client';

import { Dialog as Primitive } from 'radix-ui';
import { X } from 'lucide-react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from '../cx';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

export interface DialogContentProps extends ComponentPropsWithRef<typeof Primitive.Content> {
  /** Accessible name; shown as the heading unless `hideTitle` is set. */
  readonly title: string;
  readonly description?: string;
  readonly hideTitle?: boolean;
  /** Label of the close button (localized by the caller). */
  readonly closeLabel: string;
  readonly children: ReactNode;
}

/** Centered modal: focus is trapped inside and returns to the trigger on close (Radix). */
export function DialogContent({
  title,
  description,
  hideTitle = false,
  closeLabel,
  className,
  children,
  ...props
}: DialogContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-50 bg-overlay animate-fade-in" />
      <Primitive.Content
        className={cx(
          'fixed top-[8vh] left-1/2 z-50 flex max-h-[84vh] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-border bg-surface-raised shadow-lg animate-slide-up focus:outline-none',
          className,
        )}
        {...(description === undefined ? { 'aria-describedby': undefined } : {})}
        {...props}
      >
        <Primitive.Title className={hideTitle ? 'sr-only' : 'px-5 pt-5 text-lg font-semibold'}>
          {title}
        </Primitive.Title>
        {description === undefined ? null : (
          <Primitive.Description className="px-5 pt-1 text-sm text-fg-muted">
            {description}
          </Primitive.Description>
        )}
        {children}
        <Primitive.Close
          className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-md text-fg-muted hover:bg-surface-sunken hover:text-fg"
          aria-label={closeLabel}
        >
          <X aria-hidden="true" className="size-5" />
        </Primitive.Close>
      </Primitive.Content>
    </Primitive.Portal>
  );
}
