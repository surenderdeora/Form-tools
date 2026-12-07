import type { ComponentPropsWithRef } from 'react';
import { cx } from '../cx';

/** Placeholder with the final element's size, so content never shifts when it arrives. */
export function Skeleton({ className, ...props }: ComponentPropsWithRef<'div'>) {
  return (
    <div
      aria-hidden="true"
      className={cx('animate-pulse rounded-md bg-surface-sunken', className)}
      {...props}
    />
  );
}
