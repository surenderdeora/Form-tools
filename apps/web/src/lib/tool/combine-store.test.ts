import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { describe, expect, it } from 'vitest';
import { combineKey, CombineStore, type CombineRunner } from './combine-store';
import { objectUrl } from './object-urls';
import type { RunContext } from './queue-store';

interface Output {
  readonly blob: Blob;
  readonly names: string;
}

interface Call {
  readonly names: string;
  readonly context: RunContext;
  resolve(result: Result<Output, AppError>): void;
}

/**
 * A runner whose runs finish when the test says so. An aborted run ends as cancelled, unless
 * `ignoreAbort` lets it finish anyway, as a task that was already done does.
 */
function controlledRunner(calls: Call[], ignoreAbort = false): CombineRunner<Output> {
  return (files, context) =>
    new Promise((resolve) => {
      calls.push({ names: files.map((file) => file.name).join(','), context, resolve });
      if (ignoreAbort) return;
      context.signal.addEventListener('abort', () => {
        resolve(err(new AppError('PROCESSING_CANCELLED')));
      });
    });
}

function file(name: string): File {
  return new File([name], name, { type: 'application/pdf' });
}

function output(names: string): Output {
  return { blob: new Blob([names]), names };
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
}

function setup(minFiles = 2, ignoreAbort = false) {
  const store = new CombineStore<Output>((value) => [value.blob], minFiles);
  const calls: Call[] = [];
  const run = controlledRunner(calls, ignoreAbort);
  /** Configures the store as a workspace does once its settings can be used. */
  const configure = (settings = 's1'): void => {
    store.configure(settings, run);
  };
  const names = (): string[] => store.getSnapshot().files.map((entry) => entry.file.name);
  /** The key of a result for the files on the page with `settings`. */
  const keyNow = (settings = 's1'): string => combineKey(settings, store.getSnapshot().files);
  return { store, calls, configure, names, keyNow };
}

describe('making one file from several', () => {
  it('waits for enough files and usable settings, then uses every file in order', async () => {
    const { store, calls, configure, keyNow } = setup();
    store.add([file('a')], 10);
    configure();
    expect(store.getSnapshot().status).toBe('idle');
    store.configure(null, null);
    store.add([file('b')], 10);
    expect(store.getSnapshot().status).toBe('waiting');
    expect(calls).toHaveLength(0);
    configure();
    expect(store.getSnapshot().status).toBe('processing');
    expect(calls.map((call) => call.names)).toEqual(['a,b']);
    calls[0]?.resolve(ok(output('a,b')));
    await settle();
    expect(store.getSnapshot()).toMatchObject({ status: 'done', key: keyNow(), progress: null });
    expect(store.getSnapshot().output?.names).toBe('a,b');
    // The same files and settings are not made again.
    configure();
    expect(calls).toHaveLength(1);
  });

  it('reports the progress of the running result only', async () => {
    const { store, calls, configure } = setup(1);
    configure();
    store.add([file('a')], 10);
    calls[0]?.context.onProgress(1, 4);
    expect(store.getSnapshot().progress).toBe(0.25);
    calls[0]?.context.onProgress(1, 0);
    expect(store.getSnapshot().progress).toBe(0.25);
    calls[0]?.resolve(ok(output('a')));
    await settle();
    calls[0]?.context.onProgress(2, 4);
    expect(store.getSnapshot()).toMatchObject({ status: 'done', progress: null });
  });

  it('keeps the order people give, moving files one place and never past either end', () => {
    const { store, names } = setup();
    store.add([file('a'), file('b'), file('c')], 10);
    const [first, , third] = store.getSnapshot().files;
    store.move(third?.id ?? '', -1);
    expect(names()).toEqual(['a', 'c', 'b']);
    store.move(first?.id ?? '', -1);
    store.move(third?.id ?? '', 1);
    store.move('missing', 1);
    expect(names()).toEqual(['a', 'b', 'c']);
  });

  it('stops the run for the old files at once and makes the result again for the new ones', async () => {
    const { store, calls, configure } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    store.add([file('c')], 10);
    expect(calls[0]?.context.signal.aborted).toBe(true);
    await settle();
    expect(calls.map((call) => call.names)).toEqual(['a,b', 'a,b,c']);
    calls[1]?.resolve(ok(output('a,b,c')));
    await settle();
    expect(store.getSnapshot().output?.names).toBe('a,b,c');
  });

  it('stops a run when the settings change or get a problem, and goes on once they are fixed', async () => {
    const { store, calls, configure, keyNow } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    configure('s2');
    expect(calls[0]?.context.signal.aborted).toBe(true);
    await settle();
    expect(calls).toHaveLength(2);
    store.configure(null, null);
    await settle();
    expect(calls[1]?.context.signal.aborted).toBe(true);
    expect(store.getSnapshot().status).toBe('waiting');
    configure('s3');
    calls[2]?.resolve(ok(output('a,b')));
    await settle();
    expect(store.getSnapshot()).toMatchObject({ status: 'done', key: keyNow('s3') });
  });

  it('keeps the last result, out of date, until a new one replaces it, then frees it', async () => {
    const { store, calls, configure, keyNow } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    calls[0]?.resolve(ok(output('a,b')));
    await settle();
    const first = store.getSnapshot().output;
    if (first === null) throw new Error('no result');
    const url = objectUrl(first.blob);
    store.add([file('c')], 10);
    expect(store.getSnapshot()).toMatchObject({ status: 'processing', output: first });
    expect(store.getSnapshot().key).not.toBe(keyNow());
    calls[1]?.resolve(ok(output('a,b,c')));
    await settle();
    expect(store.getSnapshot().output?.names).toBe('a,b,c');
    // A freed object URL is made anew the next time it is asked for.
    expect(objectUrl(first.blob)).not.toBe(url);
  });

  it('takes back the last result without making it again when a change is undone', async () => {
    const { store, calls, configure, keyNow } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    calls[0]?.resolve(ok(output('a,b')));
    await settle();
    const [, second] = store.getSnapshot().files;
    store.move(second?.id ?? '', -1);
    expect(calls).toHaveLength(2);
    store.move(second?.id ?? '', 1);
    await settle();
    expect(calls).toHaveLength(2);
    expect(store.getSnapshot()).toMatchObject({ status: 'done', key: keyNow() });
    expect(store.getSnapshot().output?.names).toBe('a,b');
  });

  it('drops the result and goes back to idle when too few files are left', async () => {
    const { store, calls, configure } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    calls[0]?.resolve(ok(output('a,b')));
    await settle();
    const made = store.getSnapshot().output;
    if (made === null) throw new Error('no result');
    const url = objectUrl(made.blob);
    const [, second] = store.getSnapshot().files;
    store.remove(second?.id ?? '');
    store.remove('missing');
    expect(store.getSnapshot()).toMatchObject({ status: 'idle', output: null, key: null });
    expect(objectUrl(made.blob)).not.toBe(url);
    expect(calls).toHaveLength(1);
  });

  it('clears every file and the result, stopping a run', async () => {
    const { store, calls, configure } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    store.clear();
    await settle();
    expect(calls[0]?.context.signal.aborted).toBe(true);
    expect(store.getSnapshot()).toMatchObject({
      files: [],
      status: 'idle',
      output: null,
      error: null,
      key: null,
    });
  });

  it('shows a failure until something changes or people try again', async () => {
    const { store, calls, configure, keyNow } = setup();
    configure();
    store.add([file('a'), file('b')], 10);
    calls[0]?.resolve(err(new AppError('PDF_CORRUPT', { fileNumber: 2 })));
    await settle();
    expect(store.getSnapshot()).toMatchObject({ status: 'failed', key: keyNow(), output: null });
    expect(store.getSnapshot().error?.details).toEqual({ fileNumber: 2 });
    configure();
    expect(calls).toHaveLength(1);
    store.retry();
    expect(calls).toHaveLength(2);
    expect(store.getSnapshot()).toMatchObject({ status: 'processing', error: null });
    calls[1]?.resolve(err(new AppError('PDF_CORRUPT', { fileNumber: 2 })));
    await settle();
    // Other files forget the failure of the old ones.
    store.add([file('c')], 10);
    expect(store.getSnapshot()).toMatchObject({ status: 'processing', error: null });
    calls[2]?.resolve(ok(output('a,b,c')));
    await settle();
    // Retrying a result that did not fail does nothing.
    store.retry();
    expect(store.getSnapshot().status).toBe('done');
    expect(calls).toHaveLength(3);
  });

  it('cancels the running result when asked, dropping the out-of-date one', async () => {
    const { store, calls, configure } = setup();
    configure();
    store.cancel();
    store.add([file('a'), file('b')], 10);
    calls[0]?.resolve(ok(output('a,b')));
    await settle();
    store.add([file('c')], 10);
    store.cancel();
    await settle();
    expect(store.getSnapshot()).toMatchObject({ status: 'failed', output: null });
    expect(store.getSnapshot().error?.code).toBe('PROCESSING_CANCELLED');
    expect(calls[1]?.context.signal.aborted).toBe(true);
    configure();
    expect(calls).toHaveLength(2);
  });

  it('turns a runner that throws into a failure', async () => {
    const store = new CombineStore<Output>((value) => [value.blob], 1);
    store.add([file('a')], 10);
    store.configure('k', () => Promise.reject(new Error('bug')));
    await settle();
    expect(store.getSnapshot().error?.code).toBe('PROCESSING_FAILED');
  });

  it('takes files up to the limit and says how many were left out', () => {
    const { store, names } = setup();
    expect(store.add([file('a'), file('b'), file('c')], 2)).toBe(1);
    expect(store.add([file('d')], 2)).toBe(1);
    expect(names()).toEqual(['a', 'b']);
  });

  it('stops for good when the page goes away, and goes on when it comes back', async () => {
    const { store, calls, configure } = setup(2, true);
    let heard = 0;
    const unsubscribe = store.subscribe(() => {
      heard += 1;
    });
    configure();
    store.add([file('a'), file('b')], 10);
    unsubscribe();
    const before = heard;
    store.stop();
    expect(calls[0]?.context.signal.aborted).toBe(true);
    // A stopped run that still finishes frees its result instead of showing it.
    calls[0]?.resolve(ok(output('a,b')));
    await settle();
    expect(store.getSnapshot()).toMatchObject({ status: 'waiting', output: null });
    expect(calls).toHaveLength(1);
    expect(heard).toBe(before);
    configure();
    expect(calls).toHaveLength(2);
  });
});
