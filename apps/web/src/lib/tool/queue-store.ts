/**
 * The processing loop of a tool page (ADR-0064), outside React so that it runs the same whether
 * or not a component is rendering: it holds the queue, runs one item at a time with the current
 * settings, stops a run whose settings changed or whose file was removed, and frees the object
 * URLs of files and results it lets go. Components read it with `useSyncExternalStore`.
 */
import { AppError } from '@formtools/shared/errors';
import type { Result } from '@formtools/shared/result';
import { revokeObjectUrl } from './object-urls';
import { nextWork, queueItemId, queueReducer, type QueueAction, type QueueItem } from './queue';

export interface RunContext {
  readonly signal: AbortSignal;
  readonly onProgress: (done: number, total: number) => void;
}

export type Runner<O> = (file: File, context: RunContext) => Promise<Result<O, AppError>>;

/** Blobs an output holds, so that their object URLs are freed with it. */
export type BlobsOf<O> = (output: O) => readonly Blob[];

interface ActiveRun {
  readonly id: string;
  readonly key: string;
  readonly controller: AbortController;
  /** Stopped by the person (cancel) rather than by a change of settings. */
  cancelled: boolean;
}

export class QueueStore<O> {
  #items: readonly QueueItem<O>[] = [];
  readonly #listeners = new Set<() => void>();
  #key: string | null = null;
  #run: Runner<O> | null = null;
  #active: ActiveRun | null = null;

  constructor(private readonly blobsOf: BlobsOf<O>) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): readonly QueueItem<O>[] => this.#items;

  /** The settings to process with (null while they are invalid) and the runner they make. */
  configure(key: string | null, run: Runner<O> | null): void {
    this.#key = key;
    this.#run = run;
    const active = this.#active;
    if (active !== null && active.key !== key) active.controller.abort();
    this.#pump();
  }

  /** Adds files; returns how many did not fit under `limit`. */
  add(
    files: readonly File[],
    options: { readonly replace: boolean; readonly limit: number },
  ): number {
    const room = options.replace ? options.limit : options.limit - this.#items.length;
    const accepted = files.slice(0, Math.max(0, room));
    if (accepted.length > 0) {
      if (options.replace) {
        this.#releaseAll();
        this.#active?.controller.abort();
      }
      this.#dispatch({
        type: 'add',
        files: accepted.map((file) => ({ id: queueItemId(), file })),
        replace: options.replace,
      });
    }
    return files.length - accepted.length;
  }

  remove(id: string): void {
    const item = this.#items.find((entry) => entry.id === id);
    if (item === undefined) return;
    this.#release(item);
    if (this.#active?.id === id) this.#active.controller.abort();
    this.#dispatch({ type: 'remove', id });
  }

  clear(): void {
    this.#releaseAll();
    this.#active?.controller.abort();
    this.#dispatch({ type: 'clear' });
  }

  move(id: string, offset: -1 | 1): void {
    this.#dispatch({ type: 'move', id, offset });
  }

  /** Stops the item's run; it stays as it is until the settings change or it is retried. */
  cancel(id: string): void {
    const active = this.#active;
    if (active?.id !== id) return;
    active.cancelled = true;
    active.controller.abort();
  }

  retry(id: string): void {
    this.#dispatch({ type: 'retry', id });
  }

  /**
   * Stops the current run and lets the runner go (the page is going away): a runner kept here
   * would start the next file with the page's closed engine, in a new worker nothing closes.
   * Queued work resumes when the page configures the store again, as React does on a remount.
   */
  stop(): void {
    this.configure(null, null);
  }

  #dispatch(action: QueueAction<O>): void {
    const previous = this.#items;
    this.#items = queueReducer(previous, action);
    if (action.type === 'done' || action.type === 'failed') {
      const before = previous.find((item) => item.id === action.id);
      const after = this.#items.find((item) => item.id === action.id);
      const replaced = before?.output ?? null;
      if (replaced !== null && replaced !== after?.output) this.#releaseOutput(replaced);
    }
    for (const listener of this.#listeners) listener();
    this.#pump();
  }

  #pump(): void {
    const key = this.#key;
    const run = this.#run;
    if (this.#active !== null || key === null || run === null) return;
    const next = nextWork(this.#items, key);
    if (next === null) return;
    const active: ActiveRun = {
      id: next.id,
      key,
      controller: new AbortController(),
      cancelled: false,
    };
    this.#active = active;
    this.#dispatch({ type: 'start', id: next.id, key });
    void this.#execute(run, next.file, active);
  }

  async #execute(run: Runner<O>, file: File, active: ActiveRun): Promise<void> {
    let result: Result<O, AppError>;
    try {
      result = await run(file, {
        signal: active.controller.signal,
        onProgress: (done, total) => {
          if (this.#active === active)
            this.#dispatch({ type: 'progress', id: active.id, done, total });
        },
      });
    } catch {
      result = { ok: false, error: new AppError('PROCESSING_FAILED') };
    }
    this.#active = null;
    if (!active.controller.signal.aborted) {
      this.#dispatch(
        result.ok
          ? { type: 'done', id: active.id, key: active.key, output: result.value }
          : { type: 'failed', id: active.id, key: active.key, error: result.error },
      );
    } else if (active.cancelled) {
      this.#dispatch({
        type: 'failed',
        id: active.id,
        key: active.key,
        error: new AppError('PROCESSING_CANCELLED'),
      });
    } else {
      if (result.ok) this.#releaseOutput(result.value);
      this.#dispatch({ type: 'requeue', id: active.id });
    }
  }

  #releaseOutput(output: O): void {
    for (const blob of this.blobsOf(output)) revokeObjectUrl(blob);
  }

  #release(item: QueueItem<O>): void {
    revokeObjectUrl(item.file);
    if (item.output !== null) this.#releaseOutput(item.output);
  }

  #releaseAll(): void {
    for (const item of this.#items) this.#release(item);
  }
}
