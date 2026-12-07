import type { ComponentPropsWithRef } from 'react';
import { cx } from '../cx';

/** Page width: comfortable on 360 px phones, wide enough for a right rail on desktop. */
export function Container({ className, ...props }: ComponentPropsWithRef<'div'>) {
  return <div className={cx('mx-auto w-full max-w-6xl px-4 sm:px-6', className)} {...props} />;
}
