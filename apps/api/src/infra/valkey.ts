/**
 * Valkey connection for the API (cache, rate limits, analytics stream, live presence).
 * Commands fail fast while Valkey is unreachable — callers degrade gracefully instead of
 * queueing requests, so public endpoints never hang because of the cache (AGENTS.md §11, §15).
 */
import { Redis } from 'ioredis';
import type { Logger } from '@formtools/shared/server/logger';

export type Valkey = Redis;

export interface ValkeyOptions {
  readonly url: string;
  readonly logger: Logger;
  /** Shown in `CLIENT LIST` (e.g. "api", "api-live"). */
  readonly connectionName: string;
  readonly commandTimeoutMs?: number;
}

export function createValkey(options: ValkeyOptions): Valkey {
  const client = new Redis(options.url, {
    connectionName: options.connectionName,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 3_000,
    commandTimeout: options.commandTimeoutMs ?? 1_000,
  });
  let healthy = true;
  client.on('error', (error: Error) => {
    // ioredis emits an error on every reconnect attempt; log the transition, not the storm.
    if (healthy) {
      healthy = false;
      options.logger.warn({ err: error }, 'valkey unavailable; continuing without it');
    }
  });
  client.on('ready', () => {
    if (!healthy) options.logger.info('valkey reconnected');
    healthy = true;
  });
  return client;
}

/**
 * Shutdown: QUIT when connected (pending replies still arrive), otherwise just stop the
 * reconnect loop — during an outage there is nothing to flush and QUIT could not be sent.
 */
export async function closeValkey(client: Valkey): Promise<void> {
  if (client.status === 'ready') {
    await client.quit();
    return;
  }
  client.disconnect();
}

/** Resolves when the client is ready or the timeout passes (boot never blocks on Valkey). */
export async function waitForValkey(client: Valkey, timeoutMs: number): Promise<boolean> {
  if (client.status === 'ready') return true;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      client.off('ready', onReady);
      resolve(false);
    }, timeoutMs);
    function onReady(): void {
      clearTimeout(timer);
      resolve(true);
    }
    client.once('ready', onReady);
  });
}
