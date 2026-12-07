'use client';

import { useSyncExternalStore } from 'react';
import { cx } from '@formtools/ui/cx';
import { getServerToasts, getToasts, subscribeToasts, type ToastTone } from '@/lib/toast';

const TONES: Readonly<Record<ToastTone, string>> = {
  neutral: 'border-border bg-surface-raised text-fg',
  success: 'border-success/30 bg-success-subtle text-success',
  warning: 'border-warning/30 bg-warning-subtle text-warning',
  danger: 'border-danger/30 bg-danger-subtle text-danger',
};

/** The live region always exists, so screen readers announce every new message. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <p
          key={toast.id}
          className={cx(
            'pointer-events-auto max-w-md animate-slide-up rounded-lg border px-4 py-3 text-sm font-medium shadow-md',
            TONES[toast.tone],
          )}
        >
          {toast.message}
        </p>
      ))}
    </div>
  );
}
