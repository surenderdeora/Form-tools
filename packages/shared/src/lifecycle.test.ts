import { EventEmitter } from 'node:events';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { closeHttpServer, installLifecycle, type ShutdownStep } from './server/lifecycle';

function captureLogger() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      callback();
    },
  });
  return { logger: pino({ level: 'info' }, stream), lines };
}

function setup(steps: ShutdownStep[], timeoutMs = 1_000) {
  const emitter = new EventEmitter();
  const { logger, lines } = captureLogger();
  const exits: number[] = [];
  let resolveExit: (code: number) => void = () => undefined;
  const exited = new Promise<number>((resolve) => {
    resolveExit = resolve;
  });
  const lifecycle = installLifecycle({
    logger,
    timeoutMs,
    steps: () => steps,
    processLike: emitter,
    exit: (code) => {
      exits.push(code);
      resolveExit(code);
    },
  });
  return { emitter, lifecycle, lines, exits, exited };
}

describe('process lifecycle', () => {
  it('runs every step once on SIGTERM, even if one fails, then exits 0', async () => {
    const order: string[] = [];
    const { emitter, lifecycle, lines, exits, exited } = setup([
      {
        name: 'server',
        run: () => {
          order.push('server');
          return Promise.reject(new Error('already closed'));
        },
      },
      {
        name: 'pools',
        run: () => {
          order.push('pools');
          return Promise.resolve();
        },
      },
    ]);
    emitter.emit('SIGTERM', 'SIGTERM');
    emitter.emit('SIGINT', 'SIGINT');
    expect(lifecycle.signal.aborted).toBe(true);
    expect(await exited).toBe(0);
    await lifecycle.shutdown('again');
    expect(order).toEqual(['server', 'pools']);
    expect(exits).toEqual([0]);
    expect(lines.some((line) => line.msg === 'shutdown step failed')).toBe(true);
  });

  it('exits 1 when steps exceed the deadline', async () => {
    const { lifecycle, exited, lines } = setup(
      [{ name: 'hangs', run: () => new Promise(() => undefined) }],
      20,
    );
    void lifecycle.shutdown('test');
    expect(await exited).toBe(1);
    expect(lines.some((line) => line.msg === 'shutdown deadline exceeded')).toBe(true);
  });

  it('logs fatal and exits 1 on unhandled rejections and uncaught exceptions', async () => {
    for (const event of ['unhandledRejection', 'uncaughtException']) {
      const { emitter, exited, lines } = setup([]);
      emitter.emit(event, new Error('boom'));
      expect(await exited).toBe(1);
      expect(lines.find((line) => line.level === 60)).toBeDefined();
    }
  });
});

describe('closeHttpServer', () => {
  it('lets in-flight requests finish, then closes', async () => {
    let finish: () => void = () => undefined;
    const server = createServer((_req, res) => {
      finish = () => res.end('done');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const response = new Promise<string>((resolve) => {
      request({ port, host: '127.0.0.1' }, (res) => {
        let body = '';
        res.on('data', (chunk: Buffer) => (body += chunk.toString()));
        res.on('end', () => {
          resolve(body);
        });
      }).end();
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const closed = closeHttpServer(server, 5_000);
    finish();
    expect(await response).toBe('done');
    await closed;
    expect(server.listening).toBe(false);
  });

  it('force-closes connections that outlive the grace period', async () => {
    const server = createServer(() => undefined);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const aborted = new Promise<string>((resolve) => {
      const req = request({ port, host: '127.0.0.1' });
      req.on('error', (error: NodeJS.ErrnoException) => {
        resolve(error.code ?? 'error');
      });
      req.end();
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await closeHttpServer(server, 50);
    expect(await aborted).toBe('ECONNRESET');
  });
});
