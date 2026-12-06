/**
 * Runs the production entry point (src/main.ts) as a real child process for process-level tests
 * (main.test.ts without Docker; api.integration.test.ts against real containers).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { API_ROUTES } from '@formtools/shared/routes';
import { SITE_URL } from './helpers';

const API_ROOT = fileURLToPath(new URL('..', import.meta.url));
const STARTUP_TIMEOUT_MS = 60_000;
/** The lifecycle deadline is 10 s; anything slower is a failed graceful shutdown. */
const SHUTDOWN_TIMEOUT_MS = 12_000;

export type LogLine = Readonly<Record<string, unknown>> & { readonly msg?: string };

export interface ApiInstance {
  readonly baseUrl: string;
  readonly logs: LogLine[];
  /** Everything the process wrote to stdout and stderr. */
  output(): string;
  /** Sends SIGTERM and resolves with the exit code (graceful shutdown; POSIX only). */
  stop(): Promise<number | null>;
  /** Ends the process immediately (cleanup). */
  kill(): void;
}

export interface ApiServices {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
}

/** A TCP port that was free a moment ago (also used as a port nothing listens on). */
export async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (typeof address === 'object' && address !== null) resolve(address.port);
        else reject(new Error('no port assigned'));
      });
    });
  });
}

/** Resolves with the exit code once the process ended and all of its output was read. */
function closed(child: ChildProcess): Promise<number | null> {
  return new Promise((resolve) => {
    child.once('close', (code) => {
      resolve(code);
    });
  });
}

/** Starts the API in production mode and resolves once `/healthz` answers. */
export async function startApi(name: string, services: ApiServices): Promise<ApiInstance> {
  const port = await freePort();
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: API_ROOT,
    // Only the variables the API reads: nothing leaks in from the developer's shell.
    env: {
      PATH: process.env.PATH ?? '',
      NODE_ENV: 'production',
      LOG_LEVEL: 'debug',
      APP_VERSION: `it-${name}`,
      API_HOST: '127.0.0.1',
      API_PORT: String(port),
      SITE_URL,
      DATABASE_URL: services.databaseUrl,
      VALKEY_URL: services.valkeyUrl,
      WEB_INTERNAL_URL: 'http://127.0.0.1:3000',
      REVALIDATE_SECRET: randomBytes(32).toString('hex'),
      ENCRYPTION_KEYS: `k1:${randomBytes(32).toString('base64')}`,
      TRUST_PROXY: 'loopback',
      MEDIA_DIR: tmpdir(),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ended = closed(child);
  const logs: LogLine[] = [];
  const chunks: string[] = [];
  createInterface({ input: child.stdout }).on('line', (line) => {
    chunks.push(line);
    try {
      logs.push(JSON.parse(line) as LogLine);
    } catch {
      // Not a log line (e.g. a runtime warning); kept in the raw output only.
    }
  });
  child.stderr.on('data', (chunk: Buffer) => {
    chunks.push(chunk.toString());
  });
  const instance: ApiInstance = {
    baseUrl: `http://127.0.0.1:${String(port)}`,
    logs,
    output: () => chunks.join('\n'),
    async stop() {
      child.kill('SIGTERM');
      const timeout = delay(SHUTDOWN_TIMEOUT_MS).then(() => 'timeout' as const);
      const outcome = await Promise.race([ended, timeout]);
      if (outcome === 'timeout') {
        child.kill('SIGKILL');
        throw new Error(`api ${name} did not stop after SIGTERM:\n${instance.output()}`);
      }
      return outcome;
    },
    kill() {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    },
  };
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`api ${name} exited with ${String(child.exitCode)}:\n${instance.output()}`);
    }
    try {
      const response = await fetch(`${instance.baseUrl}${API_ROUTES.healthz}`);
      if (response.ok) return instance;
    } catch {
      // Not listening yet.
    }
    await delay(100);
  }
  instance.kill();
  throw new Error(`api ${name} did not become healthy:\n${instance.output()}`);
}

/** The first log line with this message, waiting briefly for output still in flight. */
export async function waitForLog(
  api: ApiInstance,
  message: string,
  timeoutMs = 5_000,
): Promise<LogLine | undefined> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const line = api.logs.find((entry) => entry.msg === message);
    if (line !== undefined || Date.now() > deadline) return line;
    await delay(50);
  }
}

export interface Readiness {
  status: 'ready' | 'unavailable';
  checks: { database: 'up' | 'down'; valkey: 'up' | 'down' };
}

export async function readiness(api: ApiInstance): Promise<{ status: number; body: Readiness }> {
  const response = await fetch(`${api.baseUrl}${API_ROUTES.readyz}`);
  return { status: response.status, body: (await response.json()) as Readiness };
}

/** Polls `/readyz` until `done` holds (dependencies need a moment to notice an outage). */
export async function readinessUntil(
  api: ApiInstance,
  done: (body: Readiness) => boolean,
): Promise<{ status: number; body: Readiness }> {
  const deadline = Date.now() + 15_000;
  let last = await readiness(api);
  while (!done(last.body) && Date.now() < deadline) {
    await delay(250);
    last = await readiness(api);
  }
  return last;
}

export const contactBody = (email: string) => ({
  name: 'Integration Test',
  email,
  category: 'tool-problem',
  message: 'The photo resizer could not reach 20 KB for my exam form. What should I change?',
  locale: 'en',
});

export interface Visitor {
  readonly ip: string;
  readonly userAgent: string;
}

/** A same-origin contact form submission arriving through Cloudflare. */
export function postContact(api: ApiInstance, body: object, visitor: Visitor): Promise<Response> {
  return fetch(`${api.baseUrl}${API_ROUTES.contact}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: SITE_URL,
      'user-agent': visitor.userAgent,
      'cf-connecting-ip': visitor.ip,
      'cf-ipcountry': 'IN',
    },
    body: JSON.stringify(body),
  });
}
