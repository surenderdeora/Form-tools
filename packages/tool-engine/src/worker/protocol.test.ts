import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  canRunIn,
  isTaskName,
  isThreadCapabilities,
  progressMessage,
  readProgress,
  TASK_NEEDS,
  transferables,
  type TaskName,
} from './protocol';

const NAMES: readonly TaskName[] = [
  'image',
  'signature',
  'nameDate',
  'dpi',
  'check',
  'pdfLossless',
  'pdfCompress',
  'pdfToImages',
  'imagesToPdf',
  'pdfMerge',
  'pdfSplit',
  'zip',
];

describe('task names', () => {
  it('are the names of the task table and nothing else', () => {
    expect(Object.keys(TASK_NEEDS)).toEqual(NAMES);
    for (const name of NAMES) expect(isTaskName(name)).toBe(true);
    for (const value of ['toString', '__proto__', 'constructor', 'Image', '', 1, null, {}]) {
      expect(isTaskName(value)).toBe(false);
    }
  });
});

describe('where a task can run', () => {
  it('needs nothing for bytes, a canvas for pictures and fonts as well for text', () => {
    const runnable = (canvas: boolean, fonts: boolean): TaskName[] =>
      NAMES.filter((name) => canRunIn(name, { canvas, fonts }));
    const bytesOnly: TaskName[] = ['dpi', 'check', 'pdfLossless', 'pdfMerge', 'pdfSplit', 'zip'];
    expect(runnable(false, false)).toEqual(bytesOnly);
    expect(runnable(false, true)).toEqual(bytesOnly);
    expect(runnable(true, false)).toEqual(NAMES.filter((name) => name !== 'nameDate'));
    expect(runnable(true, true)).toEqual(NAMES);
  });

  it('reads what a worker says it can do, and nothing else', () => {
    expect(isThreadCapabilities({ canvas: true, fonts: false })).toBe(true);
    for (const value of [
      { canvas: true },
      { canvas: 'yes', fonts: true },
      null,
      'closed',
      [true],
    ]) {
      expect(isThreadCapabilities(value)).toBe(false);
    }
  });
});

describe('progress reports', () => {
  it('carry two numbers, and no other message reads as one', () => {
    expect(readProgress(structuredClone(progressMessage(2, 5)))).toEqual([2, 5]);
    const others: unknown[] = [
      { progress: [2] },
      { progress: [2, 5, 1] },
      { progress: ['2', 5] },
      { progress: [2, null] },
      // comlink's own messages: a call id and a value.
      { id: 'a1b2', type: 'RAW', value: [2, 5] },
      [2, 5],
      null,
      'half',
    ];
    for (const data of others) expect(readProgress(data)).toBeNull();
  });
});

describe('buffers to move between threads', () => {
  it('lists each buffer once, wherever its views sit in the value', () => {
    const shared = new ArrayBuffer(8);
    const other = new Uint8Array(3);
    const view = new DataView(new ArrayBuffer(2));
    const value = {
      file: new Uint8Array(shared, 0, 4),
      nested: { files: [new Uint8Array(shared, 4, 4), other], view },
      count: 3,
      name: 'photo.jpg',
      none: null,
    };
    const buffers = transferables(value);
    expect(buffers).toHaveLength(3);
    for (const buffer of [shared, other.buffer, view.buffer]) expect(buffers).toContain(buffer);
  });

  it('leaves out shared memory and copes with a value that holds itself', () => {
    const looped: { bytes: Uint8Array; self?: unknown } = { bytes: new Uint8Array(1) };
    looped.self = looped;
    expect(transferables(looped)).toEqual([looped.bytes.buffer]);
    expect(transferables({ memory: new Uint8Array(new SharedArrayBuffer(4)) })).toEqual([]);
    expect(transferables('photo.jpg')).toEqual([]);
    expect(transferables(null)).toEqual([]);
  });

  /** A value to send: views of numbered buffers, text and lists, nested. */
  type Shape = { readonly buffer: number } | string | readonly Shape[];

  const { shape } = fc.letrec<{ shape: Shape }>((tie) => ({
    shape: fc.oneof(
      { depthSize: 'small' },
      fc.record({ buffer: fc.nat({ max: 3 }) }),
      fc.string({ maxLength: 3 }),
      fc.array(tie('shape'), { maxLength: 4 }),
    ),
  }));

  function build(item: Shape, pool: readonly ArrayBuffer[], views: Uint8Array[]): unknown {
    if (typeof item === 'string') return item;
    if (!('buffer' in item)) return item.map((child) => build(child, pool, views));
    const buffer = pool[item.buffer];
    if (buffer === undefined) throw new Error(`no buffer ${String(item.buffer)}`);
    const view = new Uint8Array(buffer, item.buffer % 2, 2);
    views.push(view);
    return view;
  }

  it('moves every view of any value, each buffer listed once (property)', () => {
    fc.assert(
      fc.property(shape, (item) => {
        const pool = Array.from({ length: 4 }, () => new ArrayBuffer(4));
        const views: Uint8Array[] = [];
        const value = build(item, pool, views);
        const buffers = transferables(value);
        // Listing a buffer twice, or a buffer that cannot move, makes the transfer throw.
        structuredClone(value, { transfer: buffers });
        expect(views.every((view) => view.byteLength === 0)).toBe(true);
        expect(buffers).toHaveLength(new Set(views.map((view) => view.buffer)).size);
      }),
    );
  });
});
