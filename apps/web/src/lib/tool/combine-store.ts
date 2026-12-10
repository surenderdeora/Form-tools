/**
 * Tools that make one file from several (merge PDF, JPG to PDF; ADR-0068). Like the queue store
 * (ADR-0064) it lives outside React: it holds the files in the order people give them and the
 * one result made from all of them. The result is made again whenever the files, their order or
 * the settings change, and a run made for anything else is stopped. Components read it with
 * `useSyncExternalStore`.
 */
import { AppError } from '@formtools/shared/errors';
import { err, type Result } from '@formtools/shared/result';
import { revokeObjectUrl } from './object-urls';
import { queueItemId } from './queue';
import type { BlobsOf, RunContext } from './queue-store';

export interface CombineFile {
  readonly id: string;
  readonly file: File;
}

/**
 * `idle`: too few files to make anything; `waiting`: the result is due once the settings can be
 * used; `processing`, `done` and `failed` as in the queue.
 */
export type CombineStatus = 'idle' | 'waiting' | 'processing' | 'done' | 'failed';

export interface CombineState<O> {
  readonly files: readonly CombineFile[];
  readonly status: CombineStatus;
  /** Share done (0–1) while a run that reports steps is going; null otherwise. */
  readonly progress: number | null;
  /** The last result; it stays, out of date, while one for other files or settings is made. */
  readonly output: O | null;
  readonly error: AppError | null;
  /** The key (`combineKey`) of the output or the error. */
  readonly key: string | null;
}

export type CombineRunner<O> = (
  files: readonly File[],
  context: RunContext,
) => Promise<Result<O, AppError>>;

/** What a result is made of: the settings and the files, in their order. */
export function combineKey(settingsKey: string, files: readonly CombineFile[]): string {
  return `${settingsKey}|${files.map((entry) => entry.id).join(',')}`;
}

interface ActiveRun {
  readonly key: string;
  readonly controller: AbortController;
  /** Stopped by the person (cancel) rather than by a change of files or settings. */
  cancelled: boolean;
}

const EMPTY = { status: 'idle', progress: null, output: null, error: null, key: null } as const;

/** The state before any file, as the server renders it. */
export const EMPTY_COMBINE_STATE: CombineState<never> = { files: [], ...EMPTY };

export class CombineStore<O> {
  #state: CombineState<O> = EMPTY_COMBINE_STATE;
  readonly #listeners = new Set<() => void>();
  #settingsKey: string | null = null;
  #run: CombineRunner<O> | null = null;
  #active: ActiveRun | null = null;

  /** `minFiles`: how many files make a result (2 to merge, 1 for JPG to PDF). */
  constructor(
    private readonly blobsOf: BlobsOf<O>,
    private readonly minFiles: number,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): CombineState<O> => this.#state;

  /** The settings to make the result with (null while they have a problem) and their runner. */
  configure(settingsKey: string | null, run: CombineRunner<O> | null): void {
    this.#settingsKey = settingsKey;
    this.#run = run;
    this.#pump();
  }

  /** Adds files after those there are; returns how many did not fit under `limit`. */
  add(files: readonly File[], limit: number): number {
    const room = Math.max(0, limit - this.#state.files.length);
    const accepted = files.slice(0, room);
    if (accepted.length > 0) {
      this.#setFiles([
        ...this.#state.files,
        ...accepted.map((file) => ({ id: queueItemId(), file })),
      ]);
    }
    return files.length - accepted.length;
  }

  remove(id: string): void {
    const entry = this.#state.files.find((candidate) => candidate.id === id);
    if (entry === undefined) return;
    revokeObjectUrl(entry.file);
    this.#setFiles(this.#state.files.filter((candidate) => candidate.id !== id));
  }

  move(id: string, offset: -1 | 1): void {
    const files = [...this.#state.files];
    const from = files.findIndex((entry) => entry.id === id);
    const to = from + offset;
    const moving = files[from];
    if (from < 0 || to < 0 || to >= files.length || moving === undefined) return;
    files.splice(from, 1);
    files.splice(to, 0, moving);
    this.#setFiles(files);
  }

  /** Removes every file and the result. */
  clear(): void {
    for (const entry of this.#state.files) revokeObjectUrl(entry.file);
    this.#active?.controller.abort();
    this.#replaceOutput(null);
    this.#set(EMPTY_COMBINE_STATE);
  }

  /** Stops the running result; it shows as cancelled until something changes or it is retried. */
  cancel(): void {
    const active = this.#active;
    if (active === null) return;
    active.cancelled = true;
    active.controller.abort();
  }

  /** Makes the result again after a failure. */
  retry(): void {
    if (this.#state.status !== 'failed') return;
    this.#set({ ...this.#state, status: 'waiting', error: null, key: null });
  }

  /**
   * Stops the current run and lets the runner go (the page is going away), as the queue does
   * (ADR-0064): the result is made when the page configures the store again.
   */
  stop(): void {
    this.configure(null, null);
  }

  /** The key of the result the page asks for, or null while there is none to make. */
  #wanted(): string | null {
    const { files } = this.#state;
    if (this.#settingsKey === null || files.length < this.minFiles) return null;
    return combineKey(this.#settingsKey, files);
  }

  #setFiles(files: readonly CombineFile[]): void {
    const processing = this.#state.status === 'processing';
    if (files.length < this.minFiles) {
      // Too few files to make anything: the last result matches nothing on the page any more.
      this.#replaceOutput(null);
      this.#set({
        ...this.#state,
        files,
        status: processing ? 'processing' : 'idle',
        output: null,
        error: null,
        key: null,
      });
      return;
    }
    // A run for the old files stops in #pump; a failure belonged to them.
    this.#set({
      ...this.#state,
      files,
      status: processing ? 'processing' : 'waiting',
      error: null,
    });
  }

  #set(state: CombineState<O>): void {
    this.#state = state;
    this.#emit();
    this.#pump();
  }

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }

  #pump(): void {
    const key = this.#wanted();
    const active = this.#active;
    if (active !== null) {
      if (active.key !== key) active.controller.abort();
      return;
    }
    const run = this.#run;
    if (key === null || run === null) return;
    const { files, status, key: madeWith } = this.#state;
    // A result or a failure stays until the files or the settings change, or people retry.
    if ((status === 'done' || status === 'failed') && madeWith === key) return;
    const started: ActiveRun = { key, controller: new AbortController(), cancelled: false };
    this.#active = started;
    this.#state = { ...this.#state, status: 'processing', progress: null, error: null };
    this.#emit();
    void this.#execute(
      run,
      files.map((entry) => entry.file),
      started,
    );
  }

  async #execute(run: CombineRunner<O>, files: readonly File[], active: ActiveRun): Promise<void> {
    let result: Result<O, AppError>;
    try {
      result = await run(files, {
        signal: active.controller.signal,
        onProgress: (done, total) => {
          if (this.#active !== active || total <= 0) return;
          this.#state = { ...this.#state, progress: Math.min(1, Math.max(0, done / total)) };
          this.#emit();
        },
      });
    } catch {
      result = err(new AppError('PROCESSING_FAILED'));
    }
    this.#active = null;
    if (!active.controller.signal.aborted) {
      // A failure clears the last result, which was made for other files or settings.
      this.#replaceOutput(result.ok ? result.value : null);
      const outcome: Pick<CombineState<O>, 'status' | 'output' | 'error'> = result.ok
        ? { status: 'done', output: result.value, error: null }
        : { status: 'failed', output: null, error: result.error };
      this.#set({ ...this.#state, ...outcome, progress: null, key: active.key });
      return;
    }
    if (result.ok) this.#releaseOutput(result.value);
    if (active.cancelled) {
      this.#replaceOutput(null);
      this.#set({
        ...this.#state,
        status: 'failed',
        progress: null,
        output: null,
        error: new AppError('PROCESSING_CANCELLED'),
        key: active.key,
      });
      return;
    }
    // Stopped because the files or the settings changed. If they changed back to those of the
    // last result (a move undone), that result is current again and is not made twice.
    const key = this.#wanted();
    const current = key !== null && this.#state.output !== null && this.#state.key === key;
    const status = current ? 'done' : this.#state.files.length < this.minFiles ? 'idle' : 'waiting';
    this.#set({ ...this.#state, status, progress: null });
  }

  /** Frees the object URLs of the result being replaced. */
  #replaceOutput(next: O | null): void {
    const previous = this.#state.output;
    if (previous !== null && previous !== next) this.#releaseOutput(previous);
  }

  #releaseOutput(output: O): void {
    for (const blob of this.blobsOf(output)) revokeObjectUrl(blob);
  }
}
