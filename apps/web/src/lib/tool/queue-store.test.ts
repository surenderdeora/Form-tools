import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { describe, expect, it } from 'vitest';
import { objectUrl } from './object-urls';
import { isSettled, nextWork, queueReducer, type QueueItem } from './queue';
import { QueueStore, type RunContext, type Runner } from './queue-store';

interface Output {
  readonly blob: Blob;
  readonly key: string;
}

interface Call {
  readonly file: File;
  readonly context: RunContext;
  readonly key: string;
  resolve(result: Result<Output, AppError>): void;
}

/** A runner whose runs finish when the test says so; an aborted run ends as cancelled. */
function controlledRunner(key: string, calls: Call[]): Runner<Output> {
  return (file, context) =>
    new Promise((resolve) => {
      const call: Call = { file, context, key, resolve };
      calls.push(call);
      context.signal.addEventListener('abort', () => {
        resolve(err(new AppError('PROCESSING_CANCELLED')));
      });
    });
}

function file(name: string): File {
  return new File([name], name, { type: 'image/jpeg' });
}

function output(key: string): Output {
  return { blob: new Blob([key]), key };
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
}

function store(): { queue: QueueStore<Output>; calls: Call[]; configure: (key: string) => void } {
  const queue = new QueueStore<Output>((value) => [value.blob]);
  const calls: Call[] = [];
  const configure = (key: string): void => {
    queue.configure(key, controlledRunner(key, calls));
  };
  return { queue, calls, configure };
}

function statuses(queue: QueueStore<Output>): string[] {
  return queue.getSnapshot().map((item) => `${item.file.name}:${item.status}`);
}

describe('the processing loop', () => {
  it('waits for valid settings, then runs one file at a time in queue order', async () => {
    const { queue, calls, configure } = store();
    queue.add([file('a'), file('b')], { replace: false, limit: 10 });
    expect(statuses(queue)).toEqual(['a:waiting', 'b:waiting']);
    queue.configure(null, null);
    expect(calls).toHaveLength(0);
    configure('k1');
    expect(statuses(queue)).toEqual(['a:processing', 'b:waiting']);
    calls[0]?.resolve(ok(output('k1')));
    await settle();
    expect(statuses(queue)).toEqual(['a:done', 'b:processing']);
    calls[1]?.resolve(err(new AppError('FILE_CORRUPT')));
    await settle();
    expect(statuses(queue)).toEqual(['a:done', 'b:failed']);
    expect(queue.getSnapshot()[1]?.error?.code).toBe('FILE_CORRUPT');
    expect(isSettled(queue.getSnapshot(), 'k1')).toBe(true);
  });

  it('reports progress of the running file only', async () => {
    const { queue, calls, configure } = store();
    configure('k1');
    queue.add([file('a')], { replace: false, limit: 10 });
    calls[0]?.context.onProgress(1, 4);
    expect(queue.getSnapshot()[0]?.progress).toBe(0.25);
    calls[0]?.resolve(ok(output('k1')));
    await settle();
    calls[0]?.context.onProgress(2, 4);
    expect(queue.getSnapshot()[0]).toMatchObject({ status: 'done', progress: null });
  });

  it('stops a run whose settings changed and runs every file again with the new ones', async () => {
    const { queue, calls, configure } = store();
    configure('k1');
    queue.add([file('a'), file('b')], { replace: false, limit: 10 });
    calls[0]?.resolve(ok(output('k1')));
    await settle();
    expect(statuses(queue)).toEqual(['a:done', 'b:processing']);
    configure('k2');
    expect(calls[1]?.context.signal.aborted).toBe(true);
    await settle();
    expect(calls.map((call) => `${call.file.name}@${call.key}`)).toEqual(['a@k1', 'b@k1', 'a@k2']);
    expect(statuses(queue)).toEqual(['a:processing', 'b:waiting']);
    // The old result stays visible until the new one replaces it.
    expect(queue.getSnapshot()[0]?.output?.key).toBe('k1');
    calls[2]?.resolve(ok(output('k2')));
    await settle();
    calls[3]?.resolve(ok(output('k2')));
    await settle();
    expect(queue.getSnapshot().map((item) => item.output?.key)).toEqual(['k2', 'k2']);
  });

  it('keeps a cancelled file as cancelled until it is retried', async () => {
    const { queue, calls, configure } = store();
    configure('k1');
    queue.add([file('a'), file('b')], { replace: false, limit: 10 });
    const first = queue.getSnapshot()[0];
    queue.cancel('missing');
    queue.cancel(first?.id ?? '');
    await settle();
    expect(queue.getSnapshot()[0]?.error?.code).toBe('PROCESSING_CANCELLED');
    expect(statuses(queue)).toEqual(['a:failed', 'b:processing']);
    calls[1]?.resolve(ok(output('k1')));
    await settle();
    expect(calls).toHaveLength(2);
    queue.retry(first?.id ?? '');
    expect(statuses(queue)).toEqual(['a:processing', 'b:done']);
  });

  it('stops the run of a removed file and frees the object URLs it held', async () => {
    const { queue, calls, configure } = store();
    configure('k1');
    queue.add([file('a'), file('b')], { replace: false, limit: 10 });
    const [first, second] = queue.getSnapshot();
    const preview = objectUrl(first?.file ?? new Blob());
    queue.remove(first?.id ?? '');
    queue.remove('missing');
    expect(calls[0]?.context.signal.aborted).toBe(true);
    await settle();
    expect(statuses(queue)).toEqual(['b:processing']);
    // A revoked URL is forgotten: the next request for the same Blob gets a new one.
    expect(objectUrl(first?.file ?? new Blob())).not.toBe(preview);
    const result = output('k1');
    const download = objectUrl(result.blob);
    calls[1]?.resolve(ok(result));
    await settle();
    queue.clear();
    expect(queue.getSnapshot()).toEqual([]);
    expect(objectUrl(result.blob)).not.toBe(download);
    expect(second?.file.name).toBe('b');
  });

  it('replaces the file of a single-file tool and stops its run', async () => {
    const { queue, calls, configure } = store();
    configure('k1');
    queue.add([file('a')], { replace: true, limit: 1 });
    expect(queue.add([file('b'), file('c')], { replace: true, limit: 1 })).toBe(1);
    expect(calls[0]?.context.signal.aborted).toBe(true);
    await settle();
    expect(statuses(queue)).toEqual(['b:processing']);
  });

  it('adds files up to the limit and says how many were left out', () => {
    const { queue } = store();
    expect(queue.add([file('a'), file('b')], { replace: false, limit: 3 })).toBe(0);
    expect(queue.add([file('c'), file('d'), file('e')], { replace: false, limit: 3 })).toBe(2);
    expect(queue.add([file('f')], { replace: false, limit: 3 })).toBe(1);
    expect(statuses(queue)).toEqual(['a:waiting', 'b:waiting', 'c:waiting']);
  });

  it('turns a runner that throws into PROCESSING_FAILED', async () => {
    const queue = new QueueStore<Output>((value) => [value.blob]);
    queue.configure('k1', () => Promise.reject(new Error('worker crashed')));
    queue.add([file('a')], { replace: false, limit: 1 });
    await settle();
    expect(queue.getSnapshot()[0]?.error?.code).toBe('PROCESSING_FAILED');
  });

  it('lets a page that goes away stop its run, and resumes when it comes back', async () => {
    const { queue, calls, configure } = store();
    const seen: number[] = [];
    const unsubscribe = queue.subscribe(() => seen.push(queue.getSnapshot().length));
    configure('k1');
    queue.add([file('a')], { replace: false, limit: 1 });
    queue.stop();
    await settle();
    // Nothing starts while the page is away: its engine is closed.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.context.signal.aborted).toBe(true);
    expect(statuses(queue)).toEqual(['a:waiting']);
    configure('k1');
    expect(calls[1]?.file.name).toBe('a');
    unsubscribe();
    const count = seen.length;
    queue.move(queue.getSnapshot()[0]?.id ?? '', 1);
    expect(seen).toHaveLength(count);
  });
});

describe('the queue reducer', () => {
  const items: QueueItem<Output>[] = ['a', 'b', 'c'].map((name) => ({
    id: name,
    file: file(name),
    status: 'waiting',
    progress: null,
    output: null,
    error: null,
    key: null,
  }));

  it('moves an item one place, and nowhere past either end', () => {
    const names = (list: readonly QueueItem<Output>[]): string[] => list.map((item) => item.id);
    expect(names(queueReducer(items, { type: 'move', id: 'b', offset: -1 }))).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(names(queueReducer(items, { type: 'move', id: 'c', offset: 1 }))).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(queueReducer(items, { type: 'move', id: 'x', offset: 1 })).toBe(items);
  });

  it('keeps progress between 0 and 1 and ignores it outside a run', () => {
    const running = queueReducer(items, { type: 'start', id: 'a', key: 'k' });
    expect(
      queueReducer(running, { type: 'progress', id: 'a', done: 9, total: 3 })[0]?.progress,
    ).toBe(1);
    expect(
      queueReducer(running, { type: 'progress', id: 'a', done: 1, total: 0 })[0]?.progress,
    ).toBeNull();
    expect(
      queueReducer(items, { type: 'progress', id: 'b', done: 1, total: 2 })[1]?.progress,
    ).toBeNull();
    expect(queueReducer(items, { type: 'requeue', id: 'a' })).toEqual(items);
    expect(queueReducer(items, { type: 'retry', id: 'a' })).toEqual(items);
  });

  it('finds work in queue order: waiting files, then results made with other settings', () => {
    const done = queueReducer(queueReducer(items, { type: 'start', id: 'a', key: 'k1' }), {
      type: 'done',
      id: 'a',
      key: 'k1',
      output: output('k1'),
    });
    expect(nextWork(done, 'k1')?.id).toBe('b');
    expect(nextWork(done.slice(0, 1), 'k1')).toBeNull();
    expect(nextWork(done.slice(0, 1), 'k2')?.id).toBe('a');
  });
});
