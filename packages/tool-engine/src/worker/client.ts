/**
 * Runs engine tasks for a tool page (AGENTS.md §7). Tasks run one at a time, in order, in a Web
 * Worker started on first use; their bytes move to the worker and back instead of being copied.
 * Cancelling the running task terminates the worker, which stops the work at once, and the next
 * task starts a new worker. A task the worker cannot do (no OffscreenCanvas, or no fonts for
 * canvas text), and every task in a browser where the worker cannot start, runs on the main
 * thread, where the engine awaits between steps so the page stays responsive.
 */
import { AppError, deserializeAppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { transfer, wrap, type Endpoint, type Remote } from 'comlink';
import type { EngineApi } from './expose';
import {
  canRunIn,
  isThreadCapabilities,
  readProgress,
  transferables,
  type ProgressListener,
  type TaskInputs,
  type TaskName,
  type TaskOutcome,
  type TaskOutputs,
  type ThreadCapabilities,
} from './protocol';

/** A started engine worker (or, in tests, one end of a MessageChannel). */
export interface EngineWorker extends Endpoint {
  terminate(): void;
}

export interface EngineClientOptions {
  /** Starts the engine worker; null runs every task on the main thread. */
  readonly createWorker?: (() => EngineWorker) | null;
}

export interface RunOptions {
  /** Aborting cancels the task, which then resolves with PROCESSING_CANCELLED. */
  readonly signal?: AbortSignal;
  readonly onProgress?: ProgressListener;
}

export interface EngineClient {
  /**
   * Runs a task once the tasks before it are done. The bytes in `input` move to the worker and
   * are empty on this side afterwards: read the file again to run another task on it.
   */
  run<N extends TaskName>(
    name: N,
    input: TaskInputs[N],
    options?: RunOptions,
  ): Promise<Result<TaskOutputs[N], AppError>>;
  /** Loads a task's code ahead of use, such as on first interaction or when the page is idle. */
  prepare(name: TaskName): Promise<void>;
  /** Cancels every task and ends the worker; a later task starts a new one. */
  dispose(): void;
}

function startEngineWorker(): EngineWorker {
  return new Worker(new URL('./engine.worker.ts', import.meta.url), {
    type: 'module',
    name: 'tool-engine',
  });
}

type Ending = 'failed' | 'closed';

interface WorkerHandle {
  readonly worker: EngineWorker;
  readonly remote: Remote<EngineApi>;
  /** Settles when the worker is gone: 'failed' after an error event, 'closed' once terminated. */
  readonly ended: Promise<Ending>;
  readonly end: (ending: Ending) => void;
  /** What the worker can do, or how it ended before it answered. */
  readonly capabilities: Promise<ThreadCapabilities | Ending>;
}

interface Job {
  readonly name: TaskName;
  readonly input: TaskInputs[TaskName];
  readonly options: RunOptions;
  /** Resolves the caller once; later calls do nothing. */
  readonly finish: (outcome: TaskOutcome<unknown>) => void;
  settled: boolean;
  /** While the task runs: stops its work (terminates the worker). */
  stop: (() => void) | null;
}

const CANCELLED: TaskOutcome<never> = { ok: false, error: { code: 'PROCESSING_CANCELLED' } };
const FAILED: TaskOutcome<never> = { ok: false, error: { code: 'PROCESSING_FAILED' } };

function toResult<N extends TaskName>(
  outcome: TaskOutcome<unknown>,
): Result<TaskOutputs[N], AppError> {
  if (!outcome.ok) return err(deserializeAppError(outcome.error));
  // The value comes from task N of the same table (tasks.ts), run in the worker or here.
  return ok(outcome.value as TaskOutputs[N]);
}

/** A remote call, or how the worker ended first (a call to a dead worker never answers). */
async function untilEnded<T>(
  handle: WorkerHandle,
  call: Promise<T>,
): Promise<T | Ending | 'rejected'> {
  return Promise.race([call.catch(() => 'rejected' as const), handle.ended]);
}

class WorkerEngineClient implements EngineClient {
  readonly #createWorker: (() => EngineWorker) | null;
  /** False once a worker failed to start: then every task runs on the main thread. */
  #workersUsable: boolean;
  #handle: WorkerHandle | null = null;
  readonly #queue: Job[] = [];
  #running: Job | null = null;

  constructor(createWorker: (() => EngineWorker) | null) {
    this.#createWorker = createWorker;
    this.#workersUsable = createWorker !== null;
  }

  run<N extends TaskName>(
    name: N,
    input: TaskInputs[N],
    options: RunOptions = {},
  ): Promise<Result<TaskOutputs[N], AppError>> {
    return new Promise((resolve) => {
      const { signal } = options;
      const onAbort = (): void => {
        const index = this.#queue.indexOf(job);
        if (index !== -1) this.#queue.splice(index, 1);
        job.finish(CANCELLED);
        job.stop?.();
      };
      const job: Job = {
        name,
        input,
        options,
        settled: false,
        stop: null,
        finish: (outcome) => {
          if (job.settled) return;
          job.settled = true;
          signal?.removeEventListener('abort', onAbort);
          resolve(toResult<N>(outcome));
        },
      };
      if (signal?.aborted === true) {
        job.finish(CANCELLED);
        return;
      }
      signal?.addEventListener('abort', onAbort);
      this.#queue.push(job);
      this.#pump();
    });
  }

  async prepare(name: TaskName): Promise<void> {
    const handle = await this.#workerFor(name);
    if (handle !== null) {
      await untilEnded(handle, handle.remote.prepare(name));
      return;
    }
    try {
      const { prepareTask } = await import('./tasks');
      await prepareTask(name);
    } catch {
      // Preparing is only a head start; the task reports a failure to load when it runs.
    }
  }

  dispose(): void {
    for (const job of this.#queue.splice(0)) job.finish(CANCELLED);
    const running = this.#running;
    if (running !== null) {
      running.finish(CANCELLED);
      running.stop?.();
    }
    if (this.#handle !== null) this.#discard(this.#handle, 'closed');
  }

  #pump(): void {
    if (this.#running !== null) return;
    const job = this.#queue.shift();
    if (job === undefined) return;
    this.#running = job;
    void this.#execute(job)
      .catch(() => {
        job.finish(FAILED);
      })
      .finally(() => {
        this.#running = null;
        this.#pump();
      });
  }

  async #execute(job: Job): Promise<void> {
    const handle = await this.#workerFor(job.name);
    if (job.settled) return;
    await (handle === null ? this.#runOnMainThread(job) : this.#runInWorker(job, handle));
  }

  #start(): WorkerHandle | null {
    if (this.#createWorker === null || !this.#workersUsable) return null;
    if (this.#handle !== null) return this.#handle;
    let worker: EngineWorker;
    try {
      worker = this.#createWorker();
    } catch {
      // Module workers are unsupported, or a policy forbids starting one.
      this.#workersUsable = false;
      return null;
    }
    // The executor runs at once, so `end` is the promise's resolver before anything calls it.
    let end: (ending: Ending) => void = () => undefined;
    const ended = new Promise<Ending>((resolve) => {
      end = resolve;
    });
    const remote = wrap<EngineApi>(worker);
    const answer = remote.capabilities().catch(() => 'failed' as const);
    const capabilities = Promise.race([answer, ended]).then((reply) =>
      isThreadCapabilities(reply) ? reply : reply === 'closed' ? 'closed' : 'failed',
    );
    const created: WorkerHandle = { worker, remote, ended, end, capabilities };
    const onError = (): void => {
      this.#discard(created, 'failed');
    };
    worker.addEventListener('error', onError);
    worker.addEventListener('messageerror', onError);
    this.#handle = created;
    return created;
  }

  /** Ends the worker and settles everything waiting for it. */
  #discard(handle: WorkerHandle, ending: Ending): void {
    handle.worker.terminate();
    handle.end(ending);
    if (this.#handle === handle) this.#handle = null;
  }

  /** The worker that will run task `name`, or null to run it on the main thread. */
  async #workerFor(name: TaskName): Promise<WorkerHandle | null> {
    const handle = this.#start();
    if (handle === null) return null;
    const capabilities = await handle.capabilities;
    // Closed before it answered: dispose() ended it and has answered every task already.
    if (capabilities === 'closed') return null;
    if (capabilities === 'failed') {
      // The worker never answered: its script failed to load or module workers are missing.
      this.#workersUsable = false;
      return null;
    }
    return canRunIn(name, capabilities) ? handle : null;
  }

  async #runInWorker(job: Job, handle: WorkerHandle): Promise<void> {
    // The worker runs one task at a time, so every report it sends now belongs to this task.
    const onMessage = (event: Event): void => {
      const report = event instanceof MessageEvent ? readProgress(event.data) : null;
      if (report !== null && !job.settled) job.options.onProgress?.(...report);
    };
    handle.worker.addEventListener('message', onMessage);
    job.stop = () => {
      this.#discard(handle, 'closed');
    };
    try {
      // comlink types the reply as one promise per kind of outcome; the race needs one promise.
      const call: Promise<TaskOutcome<unknown>> = handle.remote.run(
        job.name,
        transfer(job.input, transferables(job.input)),
      );
      const answer = await untilEnded(handle, call);
      // 'closed' means the task was cancelled and has been answered already.
      if (answer === 'failed' || answer === 'rejected') job.finish(FAILED);
      else if (answer !== 'closed') job.finish(answer);
    } finally {
      job.stop = null;
      handle.worker.removeEventListener('message', onMessage);
    }
  }

  async #runOnMainThread(job: Job): Promise<void> {
    let stop: () => void = () => undefined;
    const stopped = new Promise<'stopped'>((resolve) => {
      stop = () => {
        resolve('stopped');
      };
    });
    job.stop = stop;
    const work: Promise<TaskOutcome<unknown>> = import('./tasks').then(
      ({ runTask }) =>
        runTask(job.name, job.input, (done, total) => {
          // A cancelled task stops at its next step; the error is thrown away with its result.
          if (job.settled) throw new AppError('PROCESSING_CANCELLED');
          job.options.onProgress?.(done, total);
        }),
      () => FAILED,
    );
    const answer = await Promise.race([work, stopped]);
    job.stop = null;
    if (answer !== 'stopped') job.finish(answer);
    // One task at a time: the next one starts when this one has stopped.
    await work;
  }
}

/** A client for one tool page; tasks start the worker when they first need it. */
export function createEngineClient(options: EngineClientOptions = {}): EngineClient {
  return new WorkerEngineClient(
    options.createWorker === undefined ? startEngineWorker : options.createWorker,
  );
}
