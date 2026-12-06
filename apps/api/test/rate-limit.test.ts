import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createClientKeyer } from '../src/http/client-ip';
import { requestContextMiddleware } from '../src/http/context';
import { createTrustMatcher } from '../src/http/client-ip';
import {
  createRateLimiter,
  valkeyStoreFactory,
  type CommandClient,
  type RateLimitRule,
} from '../src/http/rate-limit';
import { TEST_KEYRING } from './helpers';

/** Answers the two commands rate-limit-redis sends: SCRIPT LOAD and EVALSHA (hits, ttl). */
class RecordingValkey implements CommandClient {
  readonly commands: string[][] = [];
  failing = false;
  private hits = 0;

  call(command: string, ...args: string[]): Promise<unknown> {
    this.commands.push([command, ...args]);
    if (this.failing) return Promise.reject(new Error('connection refused'));
    if (command === 'SCRIPT') return Promise.resolve('0123456789abcdef0123456789abcdef01234567');
    this.hits += 1;
    return Promise.resolve([this.hits, 60_000]);
  }
}

const rule: RateLimitRule = { name: 'test-visitor', windowMs: 60_000, limit: 2, scope: 'visitor' };

function appWith(client: RecordingValkey) {
  const app = express();
  app.use(requestContextMiddleware(createTrustMatcher(['loopback'])));
  app.use(
    createRateLimiter(rule, {
      storeFor: valkeyStoreFactory(client),
      keyer: createClientKeyer(TEST_KEYRING.active.key),
      logger: pino({ level: 'silent' }),
    }),
  );
  app.get('/', (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}

describe('Valkey-backed rate limits', () => {
  it('count under the limiter prefix with pseudonymous keys', async () => {
    const client = new RecordingValkey();
    const app = appWith(client);
    const call = () => request(app).get('/').set('CF-Connecting-IP', '203.0.113.50');
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(429);
    const increments = client.commands.filter(([command]) => command === 'EVALSHA');
    expect(increments.length).toBeGreaterThanOrEqual(3);
    const key = increments[0]?.[3] ?? '';
    expect(key.startsWith('ft:rl:test-visitor:')).toBe(true);
    expect(JSON.stringify(client.commands)).not.toContain('203.0.113.50');
  });

  it('let requests through when Valkey is down (fail open, logged)', async () => {
    const client = new RecordingValkey();
    client.failing = true;
    const app = appWith(client);
    for (let index = 0; index < 4; index += 1) {
      expect((await request(app).get('/')).status).toBe(200);
    }
  });
});
