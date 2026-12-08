/** Entry of the engine's Web Worker; client.ts starts it and talks to it through comlink. */
import type { Endpoint } from 'comlink';
import { exposeEngine } from './expose';

/** This worker's global scope, which the DOM typings describe as a window. */
const scope: Endpoint = {
  postMessage: (message: unknown, transfer: Transferable[] = []) => {
    globalThis.postMessage(message, { transfer });
  },
  addEventListener: globalThis.addEventListener.bind(globalThis),
  removeEventListener: globalThis.removeEventListener.bind(globalThis),
};

exposeEngine(scope);
