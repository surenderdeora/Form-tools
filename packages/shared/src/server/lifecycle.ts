/**
 * Process lifecycle for long-running Node services (AGENTS.md §13): graceful shutdown on
 * SIGTERM/SIGINT (stop accepting, drain within a deadline, close pools), and fatal handlers that
 * log and exit on unhandled rejections or exceptions so the container restarts cleanly.
 */
import type { Server } from 'node:http';
import type { Logger } from './logger';

export interface ShutdownStep {
  readonly name: string;
  readonly run: () => Promise<void>;
}

/** The part of `process` the lifecycle listens to (injectable for tests). */
export interface ProcessEvents {
  on(
    event: 'SIGTERM' | 'SIGINT' | 'unhandledRejection' | 'uncaughtException',
    listener: (value: unknown) => void,
  ): unknown;
}

export interface LifecycleOptions {
  readonly logger: Logger;
  /** Hard deadline for the whole shutdown; afterwards the process exits with code 1. */
  readonly timeoutMs: number;
  /** Steps run in order on shutdown (e.g. close the HTTP server, then pools). */
  readonly steps: () => readonly ShutdownStep[];
  /** Injectable for tests. */
  readonly processLike?: ProcessEvents;
  readonly exit?: (code: number) => void;
}

export interface Lifecycle {
  /** Starts a graceful shutdown (idempotent); resolves when the process is about to exit. */
  shutdown(reason: string): Promise<void>;
  /** Fires when shutdown begins, so long-lived streams (SSE) can end politely. */
  readonly signal: AbortSignal;
}

export function installLifecycle(options: LifecycleOptions): Lifecycle {
  const target: ProcessEvents = options.processLike ?? process;
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const controller = new AbortController();
  let running: Promise<void> | null = null;

  function exitAfterFlush(code: number): void {
    options.logger.flush(() => {
      exit(code);
    });
  }

  async function runSteps(): Promise<void> {
    for (const step of options.steps()) {
      try {
        await step.run();
        options.logger.info({ step: step.name }, 'shutdown step finished');
      } catch (error) {
        options.logger.error({ err: error, step: step.name }, 'shutdown step failed');
      }
    }
  }

  function shutdown(reason: string): Promise<void> {
    if (running !== null) return running;
    options.logger.info({ reason }, 'shutting down');
    controller.abort();
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => {
        resolve('timeout');
      }, options.timeoutMs);
    });
    running = Promise.race([runSteps().then(() => 'done' as const), deadline]).then((outcome) => {
      clearTimeout(timer);
      if (outcome === 'timeout') {
        options.logger.error({ timeoutMs: options.timeoutMs }, 'shutdown deadline exceeded');
        exitAfterFlush(1);
      } else {
        exitAfterFlush(0);
      }
    });
    return running;
  }

  const onSignal = (signal: unknown) => {
    void shutdown(String(signal));
  };
  target.on('SIGTERM', onSignal);
  target.on('SIGINT', onSignal);
  target.on('unhandledRejection', (reason: unknown) => {
    options.logger.fatal({ err: reason }, 'unhandled promise rejection');
    exitAfterFlush(1);
  });
  target.on('uncaughtException', (error: unknown) => {
    options.logger.fatal({ err: error }, 'uncaught exception');
    exitAfterFlush(1);
  });

  return { shutdown, signal: controller.signal };
}

/** How often keep-alive sockets that became idle during shutdown are closed. */
const IDLE_SWEEP_MS = 100;

/**
 * Stops accepting connections and closes keep-alive sockets as soon as they are idle; in-flight
 * requests get `graceMs` to finish before the remaining connections are force-closed.
 */
export function closeHttpServer(server: Server, graceMs: number): Promise<void> {
  return new Promise((resolve) => {
    const sweep = setInterval(() => {
      server.closeIdleConnections();
    }, IDLE_SWEEP_MS);
    const deadline = setTimeout(() => {
      server.closeAllConnections();
    }, graceMs);
    server.close(() => {
      clearInterval(sweep);
      clearTimeout(deadline);
      resolve();
    });
    server.closeIdleConnections();
  });
}
