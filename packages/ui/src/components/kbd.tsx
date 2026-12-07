import type { ComponentPropsWithRef } from 'react';
import { cx } from '../cx';

export function Kbd({ className, ...props }: ComponentPropsWithRef<'kbd'>) {
  return (
    <kbd
      className={cx(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-surface-sunken px-1 font-sans text-[0.6875rem] font-medium text-fg-muted',
        className,
      )}
      {...props}
    />
  );
}
