/**
 * JSON cache on Valkey. Every operation is best-effort: when Valkey is unavailable reads miss
 * and writes are skipped, so callers fall back to the database instead of failing. Keys come
 * only from CACHE_KEYS in @formtools/shared and always carry a TTL.
 */
import type { z } from 'zod';
import type { Logger } from '@formtools/shared/server/logger';

export interface JsonCache {
  /** Cached value, or null on a miss, a corrupt entry or an unavailable cache. */
  get<T>(key: string, schema: z.ZodType<T>): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  delete(...keys: string[]): Promise<void>;
}

/** The three commands the cache needs (an ioredis client satisfies this structurally). */
export interface CacheClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
}

export function createValkeyCache(client: CacheClient, logger: Logger): JsonCache {
  return {
    async get(key, schema) {
      let raw: string | null;
      try {
        raw = await client.get(key);
      } catch (error) {
        logger.debug({ err: error, key }, 'cache read skipped');
        return null;
      }
      if (raw === null) return null;
      try {
        const parsed = schema.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
      } catch {
        // Not JSON: treated exactly like a value that fails the schema (below).
      }
      logger.warn({ key }, 'discarding cache entry that no longer matches its schema');
      await this.delete(key);
      return null;
    },

    async set(key, value, ttlSeconds) {
      try {
        await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      } catch (error) {
        logger.debug({ err: error, key }, 'cache write skipped');
      }
    },

    async delete(...keys) {
      if (keys.length === 0) return;
      try {
        await client.del(...keys);
      } catch (error) {
        logger.warn({ err: error, keys }, 'cache invalidation failed; entries expire by TTL');
      }
    },
  };
}
