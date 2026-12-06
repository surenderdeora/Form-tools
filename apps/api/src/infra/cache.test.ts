import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MemoryCacheClient } from '../../test/helpers';
import { createValkeyCache } from './cache';

const schema = z.object({ name: z.string() });
const logger = pino({ level: 'silent' });

describe('JSON cache', () => {
  it('stores JSON with a TTL and validates on read', async () => {
    const client = new MemoryCacheClient();
    const cache = createValkeyCache(client, logger);
    await cache.set('k', { name: 'Site' }, 60);
    expect(client.entries.get('k')).toEqual({ value: '{"name":"Site"}', ttl: 60 });
    expect(await cache.get('k', schema)).toEqual({ name: 'Site' });
    expect(await cache.get('missing', schema)).toBeNull();
    await cache.delete('k');
    await cache.delete();
    expect(client.entries.size).toBe(0);
  });

  it('discards entries that are corrupt or from an older shape', async () => {
    const client = new MemoryCacheClient();
    const cache = createValkeyCache(client, logger);
    client.entries.set('old', { value: '{"title":"Old shape"}', ttl: 60 });
    client.entries.set('broken', { value: '{not json', ttl: 60 });
    expect(await cache.get('old', schema)).toBeNull();
    expect(await cache.get('broken', schema)).toBeNull();
    expect(client.entries.size).toBe(0);
  });

  it('degrades to misses and no-ops when Valkey is unavailable', async () => {
    const client = new MemoryCacheClient();
    client.failing = true;
    const cache = createValkeyCache(client, logger);
    expect(await cache.get('k', schema)).toBeNull();
    await expect(cache.set('k', { name: 'x' }, 60)).resolves.toBeUndefined();
    await expect(cache.delete('k')).resolves.toBeUndefined();
  });
});
