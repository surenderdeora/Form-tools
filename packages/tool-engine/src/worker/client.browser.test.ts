import { FILE_LIMIT_DEFAULTS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import type { Result } from '@formtools/shared/result';
import { expose, wrap } from 'comlink';
import { describe, expect, it } from 'vitest';
import { inspectImage } from '../image/inspect';
import type { NameDateJob } from '../image/name-date';
import type { ImageJob } from '../image/plan';
import { fetchFixture } from '../test-support/browser';
import { FIXTURES, PHOTO_SIZE } from '../test-support/fixtures';
import { SITE_FONTS } from '../test-support/fonts';
import { PDFJS_ASSETS } from '../test-support/pdfjs-assets';
import { createEngineClient, type EngineWorker } from './client';
import { createEngineApi, exposeEngine, type EngineApi } from './expose';
import {
  canRunIn,
  progressMessage,
  type TaskInputs,
  type TaskName,
  type ThreadCapabilities,
} from './protocol';

const IMAGE_LIMIT = FILE_LIMIT_DEFAULTS.imageMaxBytes;
const PDF_LIMIT = FILE_LIMIT_DEFAULTS.pdfMaxBytesDesktop;
const PHOTO_OUTPUT = { width: 200, height: 230 };

const IMAGE_JOB: ImageJob = {
  crop: null,
  ...PHOTO_OUTPUT,
  fit: 'cover',
  format: 'jpeg',
  range: null,
  quality: 0.9,
  lockDimensions: true,
  allowUpscale: false,
  dpi: null,
  background: 'keep',
};

const NAME_DATE_JOB: NameDateJob = {
  crop: null,
  ...PHOTO_OUTPUT,
  stripRatio: 0.18,
  name: 'RAHUL KUMAR',
  date: '2026-03-07',
  dateFormat: 'DD/MM/YYYY',
  format: 'jpeg',
  range: null,
  quality: 0.9,
  lockDimensions: true,
  allowUpscale: false,
  dpi: null,
};

function value<T>(result: Result<T, AppError>): T {
  if (!result.ok) throw new Error(`the task failed: ${result.error.code}`);
  return result.value;
}

function errorOf(result: Result<unknown, AppError>): AppError {
  if (result.ok) throw new Error('the task succeeded');
  return result.error;
}

async function dpiInput(dpi = 300): Promise<TaskInputs['dpi']> {
  return { file: await fetchFixture(FIXTURES.tinyJpeg), dpi, maxBytes: IMAGE_LIMIT };
}

async function imageInput(): Promise<TaskInputs['image']> {
  return { file: await fetchFixture(FIXTURES.photo), job: IMAGE_JOB, maxBytes: IMAGE_LIMIT };
}

async function nameDateInput(): Promise<TaskInputs['nameDate']> {
  const file = await fetchFixture(FIXTURES.photo);
  return { file, job: NAME_DATE_JOB, fonts: SITE_FONTS, maxBytes: IMAGE_LIMIT };
}

/** Three files of 1, 3 and 1 pages: the merge reports a step per file. */
async function mergeInput(): Promise<TaskInputs['pdfMerge']> {
  const names = [FIXTURES.pdfSingle, FIXTURES.pdfMultipage, FIXTURES.pdfSingle];
  return { files: await Promise.all(names.map(fetchFixture)), maxBytes: PDF_LIMIT };
}

function densityOf(bytes: Uint8Array): number | undefined {
  const inspected = inspectImage(bytes);
  if (!inspected.ok) throw inspected.error;
  return inspected.value.density?.x;
}

/** Whether a file went to a worker: moving its bytes there leaves it empty on this side. */
function moved(file: Uint8Array): boolean {
  return file.byteLength === 0;
}

interface PageWorker {
  readonly port: MessagePort & EngineWorker;
  terminated: boolean;
}

/**
 * Engine "workers" on this page: comlink serves the engine on one end of a MessageChannel, so
 * coverage sees the engine's side as well (V8 coverage cannot look into workers). Messages and
 * moved bytes behave as with a worker; terminating closes the channel but cannot stop work that
 * has started. `change` swaps some of the engine's calls for a test.
 */
function pageWorkers(change?: (api: EngineApi) => EngineApi) {
  const started: PageWorker[] = [];
  const createWorker = (): EngineWorker => {
    const { port1, port2 } = new MessageChannel();
    if (change === undefined) {
      exposeEngine(port2);
    } else {
      const api = createEngineApi((done, total) => {
        port2.postMessage(progressMessage(done, total));
      });
      expose(change(api), port2);
    }
    const record: PageWorker = {
      port: Object.assign(port1, {
        terminate: () => {
          record.terminated = true;
          port1.close();
          port2.close();
        },
      }),
      terminated: false,
    };
    started.push(record);
    return record.port;
  };
  return { started, createWorker };
}

/** Records when the engine starts and ends each task. */
function logging(log: string[]) {
  return (api: EngineApi): EngineApi => ({
    ...api,
    async run(name, input) {
      log.push(`start ${name}`);
      try {
        return await api.run(name, input);
      } finally {
        log.push(`end ${name}`);
      }
    },
  });
}

/** An engine that says it can do only `capabilities`. */
function limitedTo(capabilities: ThreadCapabilities) {
  return (api: EngineApi): EngineApi => ({ ...api, capabilities: () => capabilities });
}

describe('tasks in the engine worker', () => {
  it('move their bytes there and back, and resolve with the result', async () => {
    const { started, createWorker } = pageWorkers();
    const client = createEngineClient({ createWorker });
    const input = await dpiInput(240);
    expect(densityOf(value(await client.run('dpi', input)).bytes)).toBe(240);
    expect(moved(input.file)).toBe(true);
    expect(started).toHaveLength(1);
    client.dispose();
    expect(started[0]?.terminated).toBe(true);
  });

  it('fail with the engine’s errors, their code and details intact', async () => {
    const client = createEngineClient({ createWorker: pageWorkers().createWorker });
    const pdf = await fetchFixture(FIXTURES.pdfSingle);
    const error = errorOf(await client.run('dpi', { file: pdf, dpi: 300, maxBytes: IMAGE_LIMIT }));
    expect(error).toBeInstanceOf(AppError);
    expect(error.toJSON()).toEqual({
      code: 'FILE_TYPE_UNSUPPORTED',
      details: { accepted: 'JPG, PNG' },
    });
    client.dispose();
  });

  it('report every step before their result', async () => {
    const client = createEngineClient({ createWorker: pageWorkers().createWorker });
    const progress: [number, number][] = [];
    const merged = await client.run('pdfMerge', await mergeInput(), {
      onProgress: (done, total) => progress.push([done, total]),
    });
    expect(value(merged).verdict).toMatchObject({ ok: true, pageCount: 5 });
    expect(progress).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    client.dispose();
  });

  it('run one at a time, in the order they were given', async () => {
    const log: string[] = [];
    const { started, createWorker } = pageWorkers(logging(log));
    const client = createEngineClient({ createWorker });
    const merge = await mergeInput();
    const dpi = await dpiInput();
    const zip = { entries: [{ name: 'a.jpg', bytes: new Uint8Array([1]) }] };
    const results = await Promise.all([
      client.run('pdfMerge', merge),
      client.run('dpi', dpi),
      client.run('zip', zip),
    ]);
    expect(results.map((result) => result.ok)).toEqual([true, true, true]);
    expect(log).toEqual([
      'start pdfMerge',
      'end pdfMerge',
      'start dpi',
      'end dpi',
      'start zip',
      'end zip',
    ]);
    expect(started).toHaveLength(1);
    client.dispose();
  });
});

describe('cancelling', () => {
  it('drops a waiting task before it starts', async () => {
    const log: string[] = [];
    const client = createEngineClient({ createWorker: pageWorkers(logging(log)).createWorker });
    const controller = new AbortController();
    const merge = await mergeInput();
    const input = await dpiInput();
    const running = client.run('pdfMerge', merge);
    const waiting = client.run('dpi', input, { signal: controller.signal });
    controller.abort();
    expect(errorOf(await waiting).code).toBe('PROCESSING_CANCELLED');
    expect(value(await running).verdict).toMatchObject({ ok: true });
    expect(log).toEqual(['start pdfMerge', 'end pdfMerge']);
    expect(moved(input.file)).toBe(false);
    client.dispose();
  });

  it('ends the worker of a running task, and the next task starts a new one', async () => {
    const { started, createWorker } = pageWorkers();
    const client = createEngineClient({ createWorker });
    const controller = new AbortController();
    const steps: number[] = [];
    const cancelled = client.run('pdfMerge', await mergeInput(), {
      signal: controller.signal,
      onProgress: (done) => {
        steps.push(done);
        controller.abort();
      },
    });
    expect(errorOf(await cancelled).code).toBe('PROCESSING_CANCELLED');
    expect(steps).toEqual([1]);
    expect(started[0]?.terminated).toBe(true);
    const input = await dpiInput(150);
    expect(densityOf(value(await client.run('dpi', input)).bytes)).toBe(150);
    expect(moved(input.file)).toBe(true);
    expect(started).toHaveLength(2);
    client.dispose();
  });

  it('answers at once when the signal was aborted already', async () => {
    const { started, createWorker } = pageWorkers();
    const client = createEngineClient({ createWorker });
    const input = await dpiInput();
    const result = await client.run('dpi', input, { signal: AbortSignal.abort() });
    expect(errorOf(result).code).toBe('PROCESSING_CANCELLED');
    expect(started).toHaveLength(0);
    expect(moved(input.file)).toBe(false);
  });

  it('dispose cancels every task, even while the worker is starting', async () => {
    const { started, createWorker } = pageWorkers();
    const client = createEngineClient({ createWorker });
    const merge = await mergeInput();
    const input = await dpiInput();
    const first = client.run('pdfMerge', merge);
    const second = client.run('dpi', input);
    client.dispose();
    expect(errorOf(await first).code).toBe('PROCESSING_CANCELLED');
    expect(errorOf(await second).code).toBe('PROCESSING_CANCELLED');
    expect(started.map((worker) => worker.terminated)).toEqual([true]);
    expect(merge.files.some(moved)).toBe(false);
    expect(value(await client.run('dpi', await dpiInput())).kind).toBe('jpeg');
    expect(started).toHaveLength(2);
    client.dispose();
  });
});

describe('where tasks run', () => {
  it('leaves to the page what the worker cannot draw', async () => {
    const noCanvas = createEngineClient({
      createWorker: pageWorkers(limitedTo({ canvas: false, fonts: false })).createWorker,
    });
    const image = await imageInput();
    expect(value(await noCanvas.run('image', image)).size).toEqual(PHOTO_OUTPUT);
    expect(moved(image.file)).toBe(false);
    const dpi = await dpiInput();
    expect(value(await noCanvas.run('dpi', dpi)).kind).toBe('jpeg');
    expect(moved(dpi.file)).toBe(true);
    noCanvas.dispose();

    const noFonts = createEngineClient({
      createWorker: pageWorkers(limitedTo({ canvas: true, fonts: false })).createWorker,
    });
    const stamp = await nameDateInput();
    expect(value(await noFonts.run('nameDate', stamp)).size).toEqual(PHOTO_OUTPUT);
    expect(moved(stamp.file)).toBe(false);
    const picture = await imageInput();
    expect(value(await noFonts.run('image', picture)).size).toEqual(PHOTO_OUTPUT);
    expect(moved(picture.file)).toBe(true);
    noFonts.dispose();
  });

  it('runs every task on the page when a worker cannot start, load or answer', async () => {
    const attempts = { refused: 0, broken: 0 };
    // Module workers are missing, or a policy forbids starting one.
    const refused = createEngineClient({
      createWorker: () => {
        attempts.refused += 1;
        throw new DOMException('Module scripts are not supported.', 'NotSupportedError');
      },
    });
    // The script fails to load: an error event, and no answer.
    const broken = createEngineClient({
      createWorker: () => {
        attempts.broken += 1;
        const { port1 } = new MessageChannel();
        setTimeout(() => port1.dispatchEvent(new Event('error')), 0);
        return Object.assign(port1, {
          terminate: () => {
            port1.close();
          },
        });
      },
    });
    // The worker starts, but its answer is an error.
    const silent = pageWorkers((api) => ({
      ...api,
      capabilities: () => {
        throw new Error('no answer');
      },
    }));
    const mute = createEngineClient({ createWorker: silent.createWorker });
    for (const client of [refused, broken, mute]) {
      for (const dpi of [100, 200]) {
        const input = await dpiInput(dpi);
        expect(densityOf(value(await client.run('dpi', input)).bytes)).toBe(dpi);
        expect(moved(input.file)).toBe(false);
      }
    }
    expect([attempts.refused, attempts.broken, silent.started.length]).toEqual([1, 1, 1]);
    mute.dispose();
  });

  it('fails a task whose worker breaks, and starts a new worker for the next', async () => {
    const { started, createWorker } = pageWorkers();
    const client = createEngineClient({ createWorker });
    const broken = await client.run('pdfMerge', await mergeInput(), {
      onProgress: () => started[0]?.port.dispatchEvent(new Event('messageerror')),
    });
    expect(errorOf(broken).code).toBe('PROCESSING_FAILED');
    expect(started[0]?.terminated).toBe(true);
    const input = await dpiInput();
    expect(value(await client.run('dpi', input)).kind).toBe('jpeg');
    expect(moved(input.file)).toBe(true);
    expect(started).toHaveLength(2);
    client.dispose();
  });

  it('fails a task the worker throws on, or that cannot be sent to it', async () => {
    const throwing = createEngineClient({
      createWorker: pageWorkers((api) => ({
        ...api,
        run: () => Promise.reject(new Error('worker bug')),
      })).createWorker,
    });
    expect(errorOf(await throwing.run('dpi', await dpiInput())).code).toBe('PROCESSING_FAILED');
    throwing.dispose();

    const client = createEngineClient({ createWorker: pageWorkers().createWorker });
    // A function cannot be copied to another thread.
    const uncopyable = { ...(await dpiInput()), describe: () => 'photo' };
    expect(errorOf(await client.run('dpi', uncopyable)).code).toBe('PROCESSING_FAILED');
    // Reading the input breaks: the caller still gets an answer, and the queue goes on.
    const unreadable = await dpiInput();
    Object.defineProperty(unreadable, 'broken', {
      enumerable: true,
      get: () => {
        throw new Error('unreadable');
      },
    });
    expect(errorOf(await client.run('dpi', unreadable)).code).toBe('PROCESSING_FAILED');
    expect(value(await client.run('dpi', await dpiInput())).kind).toBe('jpeg');
    client.dispose();
  });

  it('runs every task on the page without workers, stopping a cancelled one at its next step', async () => {
    const client = createEngineClient({ createWorker: null });
    const input = await dpiInput(72);
    expect(densityOf(value(await client.run('dpi', input)).bytes)).toBe(72);
    expect(moved(input.file)).toBe(false);
    const controller = new AbortController();
    const steps: number[] = [];
    const cancelled = client.run('pdfMerge', await mergeInput(), {
      signal: controller.signal,
      onProgress: (done) => {
        steps.push(done);
        controller.abort();
      },
    });
    const next = client.run('dpi', await dpiInput(96));
    expect(errorOf(await cancelled).code).toBe('PROCESSING_CANCELLED');
    expect(densityOf(value(await next).bytes)).toBe(96);
    expect(steps).toEqual([1]);
  });
});

describe('preparing a task', () => {
  it('loads its code where it will run', async () => {
    const prepared: TaskName[] = [];
    const client = createEngineClient({
      createWorker: pageWorkers((api) => ({
        ...api,
        prepare: async (name) => {
          prepared.push(name);
          await api.prepare(name);
        },
      })).createWorker,
    });
    await client.prepare('zip');
    await client.prepare('pdfSplit');
    expect(prepared).toEqual(['zip', 'pdfSplit']);
    client.dispose();
    await expect(createEngineClient({ createWorker: null }).prepare('dpi')).resolves.toBe(
      undefined,
    );
  });

  it('does nothing for a name the engine does not know', async () => {
    const api = createEngineApi(() => undefined);
    // A name arrives in a message, which can say anything: the types cannot vouch for it.
    const message: { readonly name: string } = { name: 'eval' };
    const name = message.name as TaskName;
    await expect(api.prepare(name)).resolves.toBeUndefined();
    expect(await api.run(name, await dpiInput())).toEqual({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});

/** What the engine worker, started the way tool pages start it, says it can do. */
async function engineWorkerCapabilities(): Promise<ThreadCapabilities> {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await wrap<EngineApi>(worker).capabilities();
  } finally {
    worker.terminate();
  }
}

/**
 * What a plain worker in this browser offers, checked without the engine's code: a 2D
 * OffscreenCanvas with bitmaps to draw on it, and a font set. Playwright's WebKit for Windows
 * has no OffscreenCanvas, as Safari had none before 16.4.
 */
async function plainWorkerOffers(): Promise<ThreadCapabilities> {
  const source = `
    let canvas = false;
    try {
      canvas = typeof createImageBitmap === 'function' && new OffscreenCanvas(1, 1).getContext('2d') !== null;
    } catch {}
    postMessage({ canvas, fonts: typeof FontFace === 'function' && self.fonts instanceof FontFaceSet });
  `;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);
  try {
    return await new Promise((resolve) => {
      worker.onmessage = (event: MessageEvent<ThreadCapabilities>) => {
        resolve(event.data);
      };
    });
  } finally {
    worker.terminate();
    URL.revokeObjectURL(url);
  }
}

describe('the engine worker', () => {
  it('says what it can do, as a plain worker in this browser would', async () => {
    expect(await engineWorkerCapabilities()).toEqual(await plainWorkerOffers());
  });

  it('runs byte tasks there, and picture tasks there when it can draw', async () => {
    const { canvas } = await engineWorkerCapabilities();
    const client = createEngineClient();
    const dpi = await dpiInput(200);
    expect(densityOf(value(await client.run('dpi', dpi)).bytes)).toBe(200);
    expect(moved(dpi.file)).toBe(true);
    const image = await imageInput();
    expect(value(await client.run('image', image)).size).toEqual(PHOTO_OUTPUT);
    expect(moved(image.file)).toBe(canvas);
    client.dispose();
  });

  it('turns a photo as asked before cropping it', async () => {
    const client = createEngineClient();
    const input = await imageInput();
    // Turned a quarter, the 1200 × 900 photo is 900 × 1200; the job keeps its size.
    const turned = { ...input, job: { ...IMAGE_JOB, width: null, height: null }, turn: 6 } as const;
    expect(value(await client.run('image', turned)).size).toEqual({
      width: PHOTO_SIZE.height,
      height: PHOTO_SIZE.width,
    });
    client.dispose();
  });

  it('draws text there when it can draw and load fonts', async () => {
    const capabilities = await engineWorkerCapabilities();
    const client = createEngineClient();
    const stamp = await nameDateInput();
    expect(value(await client.run('nameDate', stamp)).size).toEqual(PHOTO_OUTPUT);
    expect(moved(stamp.file)).toBe(canRunIn('nameDate', capabilities));
    client.dispose();
  });

  it('draws PDF pages with pdf.js there when it can draw', async () => {
    const { canvas } = await engineWorkerCapabilities();
    const client = createEngineClient();
    const file = await fetchFixture(FIXTURES.pdfMultipage);
    const job = { ranges: null, dpi: 36, quality: 0.8 };
    const input = { file, job, assets: PDFJS_ASSETS, maxBytes: PDF_LIMIT };
    const pages = value(await client.run('pdfToImages', input));
    expect(pages.map((page) => page.page)).toEqual([1, 2, 3]);
    expect(pages.every((page) => page.verdict.ok)).toBe(true);
    expect(moved(file)).toBe(canvas);
    client.dispose();
  });

  it('reports progress, and stops at once when a task is cancelled', async () => {
    const client = createEngineClient();
    const steps: number[] = [];
    const merged = await client.run('pdfMerge', await mergeInput(), {
      onProgress: (done) => steps.push(done),
    });
    expect(value(merged).verdict).toMatchObject({ ok: true, pageCount: 5 });
    expect(steps).toEqual([1, 2, 3]);
    const controller = new AbortController();
    const cancelled = client.run('pdfMerge', await mergeInput(), {
      signal: controller.signal,
      onProgress: () => {
        controller.abort();
      },
    });
    expect(errorOf(await cancelled).code).toBe('PROCESSING_CANCELLED');
    const input = await dpiInput(120);
    expect(densityOf(value(await client.run('dpi', input)).bytes)).toBe(120);
    expect(moved(input.file)).toBe(true);
    client.dispose();
  });
});
