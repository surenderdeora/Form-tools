import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../test/helpers';
import { closeValkey, createValkey, waitForValkey } from './valkey';

describe('Valkey connection', () => {
  it('fails fast while unreachable, logs the outage once and the recovery once', async () => {
    const { logger, lines } = captureLogger();
    // Port 1 refuses connections: every command must fail immediately instead of queueing.
    const client = createValkey({ url: 'redis://127.0.0.1:1', logger, connectionName: 'test' });
    try {
      expect(await waitForValkey(client, 300)).toBe(false);
      await expect(client.get('anything')).rejects.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const outages = lines.filter(
        (line) => line.msg === 'valkey unavailable; continuing without it',
      );
      expect(outages).toHaveLength(1);

      const ready = waitForValkey(client, 1_000);
      client.emit('ready');
      expect(await ready).toBe(true);
      expect(lines.filter((line) => line.msg === 'valkey reconnected')).toHaveLength(1);
      client.emit('ready');
      expect(lines.filter((line) => line.msg === 'valkey reconnected')).toHaveLength(1);
    } finally {
      client.disconnect();
    }
  });

  it('closes immediately during an outage instead of waiting to send QUIT', async () => {
    const { logger } = captureLogger();
    const client = createValkey({ url: 'redis://127.0.0.1:1', logger, connectionName: 'test' });
    expect(await waitForValkey(client, 200)).toBe(false);
    const started = performance.now();
    await closeValkey(client);
    expect(performance.now() - started).toBeLessThan(100);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.status).toBe('end');
  });
});
