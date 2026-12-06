/**
 * Test harness: the real app wired to an in-process PostgreSQL 19 (PGlite, all migrations
 * applied), a Map-backed cache client and in-memory rate-limit stores. The Valkey-backed
 * implementations are covered by the integration suite against real containers.
 */
import { Writable } from 'node:stream';
import type { Express } from 'express';
import { pino } from 'pino';
import { encryptionKeysSchema } from '@formtools/config/env';
import { createTestDatabase, type TestDatabase } from '@formtools/db/testing';
import { createApp } from '../src/app';
import type { AppEnv, DependencyProbes } from '../src/deps';
import { createClientKeyer } from '../src/http/client-ip';
import type { RateLimitStoreFactory } from '../src/http/rate-limit';
import { createValkeyCache, type CacheClient, type JsonCache } from '../src/infra/cache';
import { createSecretBox, type SecretBox } from '../src/infra/crypto';
import type { TurnstileClient, TurnstileVerification } from '../src/modules/contact/turnstile';

export const SITE_URL = 'https://forms.example';

/** Two fixed AES-256 keys: k2 is active, k1 is the previous key (rotation tests). */
export const TEST_KEYRING = encryptionKeysSchema.parse(
  `k2:${Buffer.alloc(32, 2).toString('base64')},k1:${Buffer.alloc(32, 1).toString('base64')}`,
);

export type LogLine = Record<string, unknown> & { msg?: string; level?: number };

export function captureLogger() {
  const lines: LogLine[] = [];
  const raw: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      const text = chunk.toString();
      raw.push(text);
      lines.push(JSON.parse(text) as LogLine);
      callback();
    },
  });
  return { logger: pino({ level: 'debug' }, stream), lines, raw };
}

/** Map-backed stand-in for Valkey's GET/SET EX/DEL with the same string semantics. */
export class MemoryCacheClient implements CacheClient {
  readonly entries = new Map<string, { value: string; ttl: number }>();
  failing = false;

  private check(): void {
    if (this.failing)
      throw new Error('Stream isn’t writeable and enableOfflineQueue options is false');
  }

  get(key: string): Promise<string | null> {
    this.check();
    return Promise.resolve(this.entries.get(key)?.value ?? null);
  }

  set(key: string, value: string, _mode: 'EX', seconds: number): Promise<unknown> {
    this.check();
    this.entries.set(key, { value, ttl: seconds });
    return Promise.resolve('OK');
  }

  del(...keys: string[]): Promise<number> {
    this.check();
    let removed = 0;
    for (const key of keys) if (this.entries.delete(key)) removed += 1;
    return Promise.resolve(removed);
  }
}

export class FakeTurnstile implements TurnstileClient {
  readonly calls: { secret: string; token: string; remoteIp: string | null }[] = [];
  next: TurnstileVerification | Error = {
    success: true,
    errorCodes: [],
    hostname: 'forms.example',
  };

  verify(input: { secret: string; token: string; remoteIp: string | null }) {
    this.calls.push(input);
    return this.next instanceof Error ? Promise.reject(this.next) : Promise.resolve(this.next);
  }
}

export interface TestAppOptions {
  readonly env?: Partial<AppEnv>;
  readonly probes?: Partial<DependencyProbes>;
  readonly rateLimitStore?: RateLimitStoreFactory;
  /** Reuse an existing database (e.g. to share fixtures between apps). */
  readonly database?: TestDatabase;
}

export interface TestApp {
  readonly app: Express;
  readonly database: TestDatabase;
  readonly cacheClient: MemoryCacheClient;
  readonly cache: JsonCache;
  readonly secretBox: SecretBox;
  readonly turnstile: FakeTurnstile;
  readonly logs: LogLine[];
  readonly rawLogs: string[];
  close(): Promise<void>;
}

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const database = options.database ?? (await createTestDatabase());
  const { logger, lines, raw } = captureLogger();
  const cacheClient = new MemoryCacheClient();
  const cache = createValkeyCache(cacheClient, logger);
  const secretBox = createSecretBox(TEST_KEYRING);
  const turnstile = new FakeTurnstile();
  const env: AppEnv = {
    NODE_ENV: 'test',
    SITE_URL,
    APP_VERSION: 'test',
    TRUST_PROXY: ['loopback'],
    ...options.env,
  };
  const { app } = createApp({
    env,
    logger,
    db: database.db,
    cache,
    secretBox,
    rateLimitStore: options.rateLimitStore ?? (() => undefined),
    clientKeyer: createClientKeyer(TEST_KEYRING.active.key),
    probes: {
      database: () => Promise.resolve(),
      valkey: () => Promise.resolve(),
      ...options.probes,
    },
    turnstile,
  });
  return {
    app,
    database,
    cacheClient,
    cache,
    secretBox,
    turnstile,
    logs: lines,
    rawLogs: raw,
    async close() {
      if (options.database === undefined) await database.client.close();
    },
  };
}
