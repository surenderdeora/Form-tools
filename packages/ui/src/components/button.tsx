import { Slot } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cx } from '../cx';

const BASE =
  'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[1.15em] [&_svg]:shrink-0';

const VARIANTS = {
  primary: 'bg-accent text-on-accent shadow-xs hover:bg-accent-hover',
  secondary: 'border border-border-strong bg-surface-raised text-fg hover:bg-surface-sunken',
  ghost: 'text-fg hover:bg-surface-sunken',
  subtle: 'bg-accent-subtle text-accent-text hover:bg-surface-sunken',
} as const;

/** Every size keeps a touch target of at least 44 px (AGENTS.md §6). */
const SIZES = {
  md: 'h-11 gap-2 px-4 text-[0.9375rem]',
  lg: 'h-12 gap-2.5 px-6 text-base',
  icon: 'size-11',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Button styling for elements that are not <button> (links rendered by the router). */
export function buttonClassName(
  options: { variant?: ButtonVariant; size?: ButtonSize; className?: string | undefined } = {},
): string {
  return cx(
    BASE,
    VARIANTS[options.variant ?? 'primary'],
    SIZES[options.size ?? 'md'],
    options.className,
  );
}

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  /** Render the single child element with button styling (e.g. a link). */
  readonly asChild?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  asChild = false,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = buttonClassName({ variant, size, className });
  if (asChild) return <Slot.Root className={classes} {...props} />;
  return <button type={type} className={classes} {...props} />;
}
