import type { ComponentPropsWithRef } from 'react';
import { cx } from '../cx';

export function Card({ className, ...props }: ComponentPropsWithRef<'div'>) {
  return (
    <div
      className={cx('rounded-lg border border-border bg-surface-raised shadow-xs', className)}
      {...props}
    />
  );
}
