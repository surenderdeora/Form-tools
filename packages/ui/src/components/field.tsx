/**
 * Form field primitives (AGENTS.md §6): visible labels, hints and errors that controls reference
 * with `aria-describedby`. Controls are 48 px tall with 16 px text, so iOS never zooms in.
 */
import { CircleAlert } from 'lucide-react';
import type { ComponentPropsWithRef } from 'react';
import { cx } from '../cx';

/** Styling for <input>, <select> and <textarea>; `invalid` switches to the danger border. */
export function fieldControlClassName(
  options: { readonly invalid?: boolean; readonly className?: string | undefined } = {},
): string {
  return cx(
    'w-full rounded-md border bg-surface-raised px-3 text-base text-fg shadow-xs placeholder:text-fg-subtle focus-visible:border-accent',
    options.invalid === true ? 'border-danger' : 'border-border-strong',
    options.className,
  );
}

/** A visible label; `htmlFor` is required, so every label names its control. */
export function FieldLabel({
  htmlFor,
  className,
  ...props
}: ComponentPropsWithRef<'label'> & { readonly htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className={cx('block font-medium text-fg', className)} {...props} />
  );
}

export function FieldHint({ className, ...props }: ComponentPropsWithRef<'p'>) {
  return <p className={cx('mt-1 text-sm text-fg-muted', className)} {...props} />;
}

/** The message for an invalid field: text plus an icon, never colour alone (WCAG 1.4.1). */
export function FieldError({ className, children, ...props }: ComponentPropsWithRef<'p'>) {
  return (
    <p
      className={cx('mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger', className)}
      {...props}
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
