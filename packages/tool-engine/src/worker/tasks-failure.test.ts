import { describe, expect, it, vi } from 'vitest';
import { prepareTask, runTask } from './tasks';

// An engine that throws (a bug, or a phone running out of memory) ...
vi.mock('../zip/zip', () => ({
  zipFiles: () => {
    throw new RangeError('Array buffer allocation failed');
  },
}));

// ... and an engine whose code fails to download.
vi.mock('../image/dpi', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

const PROCESSING_FAILED = { ok: false, error: { code: 'PROCESSING_FAILED' } };

describe('a task that fails outside the engine’s own checks', () => {
  it('resolves with PROCESSING_FAILED instead of throwing', async () => {
    const entries = [{ name: 'a.jpg', bytes: new Uint8Array([1]) }];
    expect(await runTask('zip', { entries }, () => undefined)).toEqual(PROCESSING_FAILED);
  });

  it('leaves code that failed to load for the task to report when it runs', async () => {
    await expect(prepareTask('dpi')).resolves.toBeUndefined();
    const input = { file: new Uint8Array([0xff, 0xd8]), dpi: 300, maxBytes: 1000 };
    expect(await runTask('dpi', input, () => undefined)).toEqual(PROCESSING_FAILED);
  });
});
