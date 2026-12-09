/**
 * The files of a tool page and their processing state (ADR-0064), as a pure reducer: every tool
 * keeps a queue, single-file tools simply replace its one item. Processing runs one item at a
 * time; an item is (re)processed when it waits or when its result was made with settings that
 * have changed since.
 */
import type { AppError } from '@formtools/shared/errors';

export type ItemStatus = 'waiting' | 'processing' | 'done' | 'failed';

export interface QueueItem<O> {
  readonly id: string;
  readonly file: File;
  readonly status: ItemStatus;
  /** Share done (0–1) while a task that reports steps runs; null otherwise. */
  readonly progress: number | null;
  readonly output: O | null;
  readonly error: AppError | null;
  /** The settings the output or the error belongs to. */
  readonly key: string | null;
}

export type QueueAction<O> =
  | {
      readonly type: 'add';
      readonly files: readonly { readonly id: string; readonly file: File }[];
      /** Single-file tools replace what they hold. */
      readonly replace: boolean;
    }
  | { readonly type: 'remove'; readonly id: string }
  | { readonly type: 'move'; readonly id: string; readonly offset: -1 | 1 }
  | { readonly type: 'clear' }
  | { readonly type: 'start'; readonly id: string; readonly key: string }
  | {
      readonly type: 'progress';
      readonly id: string;
      readonly done: number;
      readonly total: number;
    }
  | { readonly type: 'done'; readonly id: string; readonly key: string; readonly output: O }
  | { readonly type: 'failed'; readonly id: string; readonly key: string; readonly error: AppError }
  /** A run stopped because its settings changed or its turn was taken: it waits again. */
  | { readonly type: 'requeue'; readonly id: string }
  | { readonly type: 'retry'; readonly id: string };

function update<O>(
  items: readonly QueueItem<O>[],
  id: string,
  change: (item: QueueItem<O>) => QueueItem<O>,
): readonly QueueItem<O>[] {
  return items.map((item) => (item.id === id ? change(item) : item));
}

function waiting<O>(id: string, file: File): QueueItem<O> {
  return { id, file, status: 'waiting', progress: null, output: null, error: null, key: null };
}

export function queueReducer<O>(
  items: readonly QueueItem<O>[],
  action: QueueAction<O>,
): readonly QueueItem<O>[] {
  switch (action.type) {
    case 'add': {
      const added = action.files.map(({ id, file }) => waiting<O>(id, file));
      return action.replace ? added : [...items, ...added];
    }
    case 'remove':
      return items.filter((item) => item.id !== action.id);
    case 'move': {
      const from = items.findIndex((item) => item.id === action.id);
      const to = from + action.offset;
      const moving = items[from];
      if (from < 0 || to < 0 || to >= items.length || moving === undefined) return items;
      const reordered = items.filter((item) => item.id !== action.id);
      reordered.splice(to, 0, moving);
      return reordered;
    }
    case 'clear':
      return [];
    case 'start':
      return update(items, action.id, (item) => ({
        ...item,
        status: 'processing',
        progress: null,
        error: null,
      }));
    case 'progress':
      return update(items, action.id, (item) =>
        item.status === 'processing' && action.total > 0
          ? { ...item, progress: Math.min(1, Math.max(0, action.done / action.total)) }
          : item,
      );
    case 'done':
      return update(items, action.id, (item) => ({
        ...item,
        status: 'done',
        progress: null,
        output: action.output,
        error: null,
        key: action.key,
      }));
    case 'failed':
      // A result made with other settings would no longer match what the page shows.
      return update(items, action.id, (item) => ({
        ...item,
        status: 'failed',
        progress: null,
        output: null,
        error: action.error,
        key: action.key,
      }));
    case 'requeue':
      return update(items, action.id, (item) =>
        item.status === 'processing' ? { ...item, status: 'waiting', progress: null } : item,
      );
    case 'retry':
      return update(items, action.id, (item) =>
        item.status === 'failed' ? { ...item, status: 'waiting', error: null, key: null } : item,
      );
  }
}

/** The item to process next for the settings `key`, in queue order. */
export function nextWork<O>(items: readonly QueueItem<O>[], key: string): QueueItem<O> | null {
  return (
    items.find(
      (item) => item.status === 'waiting' || (item.status !== 'processing' && item.key !== key),
    ) ?? null
  );
}

/** Every item is processed with the settings `key` (nothing left to do). */
export function isSettled<O>(items: readonly QueueItem<O>[], key: string): boolean {
  return nextWork(items, key) === null && items.every((item) => item.status !== 'processing');
}

let lastId = 0;

/** An id for a queued file, unique on the page. */
export function queueItemId(): string {
  lastId += 1;
  return `file-${String(lastId)}`;
}
