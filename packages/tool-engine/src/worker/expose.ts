/**
 * The engine's side of the worker (AGENTS.md §7): comlink serves the task table on an endpoint,
 * which is the worker's global scope in engine.worker.ts. Results move back without copying
 * their bytes, and progress reports go out on the same endpoint ahead of them.
 */
import { AppError } from '@formtools/shared/errors';
import { expose, transfer, type Endpoint } from 'comlink';
import {
  isTaskName,
  progressMessage,
  transferables,
  type ProgressListener,
  type TaskInputs,
  type TaskName,
  type TaskOutcome,
  type TaskOutputs,
  type ThreadCapabilities,
} from './protocol';
import { prepareTask, runTask, threadCapabilities } from './tasks';

export interface EngineApi {
  capabilities(): ThreadCapabilities;
  prepare(name: TaskName): Promise<void>;
  run(name: TaskName, input: TaskInputs[TaskName]): Promise<TaskOutcome<TaskOutputs[TaskName]>>;
}

/** The calls the page can make; `onProgress` hears the steps of the task that is running. */
export function createEngineApi(onProgress: ProgressListener): EngineApi {
  return {
    capabilities: threadCapabilities,
    async prepare(name) {
      if (isTaskName(name)) await prepareTask(name);
    },
    async run(name, input) {
      // The page is trusted, but a name is checked before it selects code to run.
      if (!isTaskName(name)) return { ok: false, error: new AppError('INPUT_INVALID').toJSON() };
      const outcome = await runTask(name, input, onProgress);
      return transfer(outcome, transferables(outcome));
    },
  };
}

/** Serves the engine on `endpoint`: the worker's global scope, or one end of a MessageChannel. */
export function exposeEngine(endpoint: Endpoint): void {
  const api = createEngineApi((done, total) => {
    endpoint.postMessage(progressMessage(done, total));
  });
  expose(api, endpoint);
}
