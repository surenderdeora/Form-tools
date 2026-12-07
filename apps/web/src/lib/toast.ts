/**
 * Transient messages (AGENTS.md §6). A tiny store read with useSyncExternalStore by <Toaster>;
 * any client component can call showToast().
 */
export type ToastTone = 'neutral' | 'success' | 'warning' | 'danger';

export interface Toast {
  readonly id: number;
  readonly message: string;
  readonly tone: ToastTone;
}

export const TOAST_DURATION_MS = 4000;
const MAX_VISIBLE = 3;
const EMPTY: readonly Toast[] = [];

let toasts: readonly Toast[] = EMPTY;
let nextId = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function dismissToast(id: number): void {
  const remaining = toasts.filter((toast) => toast.id !== id);
  if (remaining.length === toasts.length) return;
  toasts = remaining;
  emit();
}

export function showToast(
  message: string,
  tone: ToastTone = 'neutral',
  durationMs = TOAST_DURATION_MS,
): number {
  const id = nextId;
  nextId += 1;
  toasts = [...toasts, { id, message, tone }].slice(-MAX_VISIBLE);
  emit();
  setTimeout(() => {
    dismissToast(id);
  }, durationMs);
  return id;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): readonly Toast[] {
  return toasts;
}

export function getServerToasts(): readonly Toast[] {
  return EMPTY;
}
