import { TARGET_SEARCH } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import fc from 'fast-check';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../test-support/fixtures';
import { decodeWithSharp, readFixture } from '../test-support/node';
import { area, shrinkStep } from './geometry';
import { padJpegWithin, readJpegInfo } from './jpeg';
import type { Size } from './orientation';
import { QUALITY_LEVELS, searchTarget, type TargetSearch } from './target';

/** Only lengths matter to the search, so model files are views of one zero-filled buffer. */
const ZEROS = new ArrayBuffer(8_000_000);

/**
 * A model encoder: the file grows with the area and the square of the quality, as JPEG files of
 * photos do.
 */
function modelEncoder(bytesPerPixel: number, calls: { count: number }) {
  return async (size: Size, quality: number): Promise<Result<Uint8Array, AppError>> => {
    calls.count += 1;
    await Promise.resolve();
    return ok(new Uint8Array(ZEROS, 0, modelBytes(size, quality, bytesPerPixel)));
  };
}

/** Answers with the given results in order. */
function scripted(results: readonly Result<Uint8Array, AppError>[]) {
  let call = 0;
  return async (): Promise<Result<Uint8Array, AppError>> => {
    await Promise.resolve();
    const result = results[call] ?? err(new AppError('PROCESSING_FAILED'));
    call += 1;
    return result;
  };
}

function modelBytes(size: Size, quality: number, bytesPerPixel: number): number {
  return Math.round(300 + area(size) * bytesPerPixel * (0.02 + quality ** 2));
}

const modelPad = (bytes: Uint8Array, atLeast: number, atMost: number): Uint8Array | null => {
  const extra = Math.max(atLeast, 4);
  return extra <= atMost ? new Uint8Array(bytes.length + extra) : null;
};

const searchArbitrary = fc.record({
  width: fc.integer({ min: 16, max: 1500 }),
  height: fc.integer({ min: 16, max: 1500 }),
  bytesPerPixel: fc.double({ min: 0.05, max: 1.5, noNaN: true }),
  maxBytes: fc.integer({ min: 500, max: 2_000_000 }),
  window: fc.double({ min: 0, max: 1, noNaN: true }),
  shrink: fc.boolean(),
  grow: fc.boolean(),
  pad: fc.boolean(),
  floor: fc.boolean(),
});

const FLOOR = TARGET_SEARCH.shrinkFloorQuality;

/** The floor a generated search uses, and the lowest quality it may use at a size that can shrink. */
function floorOf(input: { readonly floor: boolean }) {
  return input.floor
    ? { shrinkFloor: FLOOR, lowestWhileShrinking: FLOOR }
    : { shrinkFloor: null, lowestWhileShrinking: TARGET_SEARCH.minQuality };
}

/** Shrink steps from one size to another, or null when shrinking never reaches it. */
function stepsBetween(from: Size, to: Size): number | null {
  let size: Size | null = from;
  for (let steps = 0; size !== null; steps += 1) {
    if (size.width === to.width && size.height === to.height) return steps;
    size = shrinkStep(size);
  }
  return null;
}

describe('quality levels', () => {
  it('run from 0.05 to 0.95 in steps of 0.01, the shrinking floor among them', () => {
    expect(QUALITY_LEVELS).toHaveLength(91);
    expect(QUALITY_LEVELS[0]).toBe(TARGET_SEARCH.minQuality);
    expect(QUALITY_LEVELS.at(-1)).toBe(TARGET_SEARCH.maxQuality);
    expect(QUALITY_LEVELS[45]).toBe(0.5);
    // A floor outside the levels would be ignored by the search.
    expect(QUALITY_LEVELS).toContain(FLOOR);
  });
});

describe('the target search on a model encoder', () => {
  it('finds a file in range whenever it reports one, and keeps to its limits', async () => {
    await fc.assert(
      fc.asyncProperty(searchArbitrary, async (input) => {
        const calls = { count: 0 };
        const size = { width: input.width, height: input.height };
        const minBytes = Math.floor(input.maxBytes * input.window * 0.9);
        const search: TargetSearch<number> = {
          levels: QUALITY_LEVELS,
          encode: modelEncoder(input.bytesPerPixel, calls),
          range: { minBytes, maxBytes: input.maxBytes },
          size,
          shrink: input.shrink,
          grow: input.grow,
          shrinkFloor: floorOf(input).shrinkFloor,
          pad: input.pad ? modelPad : null,
        };
        const result = await searchTarget(search);
        if (!result.ok) return false;
        const outcome = result.value;
        const withinBudget =
          calls.count === outcome.encodes &&
          outcome.encodes <= (TARGET_SEARCH.maxScaleSteps + 1) * TARGET_SEARCH.maxQualityIterations;
        if (outcome.kind === 'too-large') {
          const { smallest } = outcome;
          return (
            withinBudget &&
            smallest.bytes.length > input.maxBytes &&
            smallest.level === TARGET_SEARCH.minQuality &&
            (input.shrink ||
              (smallest.size.width === size.width && smallest.size.height === size.height))
          );
        }
        const length = outcome.bytes.length;
        const sizeKept = outcome.size.width === size.width && outcome.size.height === size.height;
        const grew = area(outcome.size) > area(size);
        const reachedMinimum = length >= minBytes || !input.pad || input.maxBytes - minBytes < 4;
        return (
          withinBudget &&
          length <= input.maxBytes &&
          reachedMinimum &&
          (input.shrink || input.grow || sizeKept) &&
          (!grew || input.grow)
        );
      }),
      { numRuns: 300 },
    );
  });

  it('picks the highest quality that fits, shrinking only when the lowest allowed one does not', async () => {
    await fc.assert(
      fc.asyncProperty(searchArbitrary, async (input) => {
        const size = { width: input.width, height: input.height };
        const { shrinkFloor, lowestWhileShrinking } = floorOf(input);
        const result = await searchTarget({
          levels: QUALITY_LEVELS,
          encode: modelEncoder(input.bytesPerPixel, { count: 0 }),
          range: { minBytes: 0, maxBytes: input.maxBytes },
          size,
          shrink: input.shrink,
          grow: false,
          shrinkFloor,
          pad: null,
        });
        if (!result.ok || result.value.kind !== 'found') return true;
        const { level, size: chosen } = result.value;
        const shrank = chosen.width !== size.width || chosen.height !== size.height;
        // It shrank only because the lowest quality allowed at the larger size did not fit.
        if (shrank && modelBytes(size, lowestWhileShrinking, input.bytesPerPixel) <= input.maxBytes)
          return false;
        const next = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(level) + 1];
        return next === undefined || modelBytes(chosen, next, input.bytesPerPixel) > input.maxBytes;
      }),
      { numRuns: 300 },
    );
  });

  it('goes under the floor only at a size it cannot shrink any further', async () => {
    await fc.assert(
      fc.asyncProperty(searchArbitrary, async (input) => {
        const size = { width: input.width, height: input.height };
        const result = await searchTarget({
          levels: QUALITY_LEVELS,
          encode: modelEncoder(input.bytesPerPixel, { count: 0 }),
          range: { minBytes: 0, maxBytes: input.maxBytes },
          size,
          shrink: true,
          grow: false,
          shrinkFloor: FLOOR,
          pad: null,
        });
        if (!result.ok || result.value.kind !== 'found' || result.value.level >= FLOOR) return true;
        const chosen = result.value.size;
        const steps = stepsBetween(size, chosen);
        return (
          steps !== null && (shrinkStep(chosen) === null || steps >= TARGET_SEARCH.maxScaleSteps)
        );
      }),
      { numRuns: 300 },
    );
  });

  it('without a floor, shrinks in steps of 0.9 until the lowest quality fits', async () => {
    const calls = { count: 0 };
    const result = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: modelEncoder(1, calls),
      range: { minBytes: 0, maxBytes: 10_000 },
      size: { width: 1000, height: 1000 },
      shrink: true,
      grow: false,
      shrinkFloor: null,
      pad: null,
    });
    // The lowest quality fits under an area of 9700 / 0.0225 = 431 111 px: 1000, 900, 810,
    // 729, then 656 px wide. Each size that is too large costs one encode.
    expect(result).toMatchObject({
      ok: true,
      value: { kind: 'found', size: { width: 656, height: 656 } },
    });
    expect(calls.count).toBeLessThanOrEqual(4 + TARGET_SEARCH.maxQualityIterations);
  });

  it('with the floor, shrinks until the floor quality fits, then raises the quality', async () => {
    const calls = { count: 0 };
    const result = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: modelEncoder(1, calls),
      range: { minBytes: 0, maxBytes: 10_000 },
      size: { width: 1000, height: 1000 },
      shrink: true,
      grow: false,
      shrinkFloor: FLOOR,
      pad: null,
    });
    // Quality 0.6 fits under an area of 9700 / 0.38 = 25 526 px. Shrinking by 0.9 and rounding
    // goes 1000, 900, … 185, 167 (10 898 bytes at 0.6), then 150 px (8850 bytes). At 150 px the
    // highest quality that fits is 0.64: 0.02 + q² ≤ 9700 / 22 500.
    expect(result).toMatchObject({
      ok: true,
      value: { kind: 'found', size: { width: 150, height: 150 }, level: 0.64 },
    });
    // 18 sizes too large, one encode each, then one quality search.
    expect(calls.count).toBeLessThanOrEqual(18 + TARGET_SEARCH.maxQualityIterations);
  });

  it('grows a small picture to reach the minimum, then pads when growing overshoots', async () => {
    const grown = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: modelEncoder(0.3, { count: 0 }),
      range: { minBytes: 40_000, maxBytes: 60_000 },
      size: { width: 100, height: 100 },
      shrink: true,
      grow: true,
      shrinkFloor: FLOOR,
      pad: null,
    });
    if (!grown.ok || grown.value.kind !== 'found') throw new Error('expected a file');
    expect(grown.value.size.width).toBeGreaterThan(100);
    expect(grown.value.bytes.length).toBeGreaterThanOrEqual(40_000);
    expect(grown.value.bytes.length).toBeLessThanOrEqual(60_000);

    // A window so narrow that no size lands in it: the last file under it is padded.
    const narrow = await searchTarget({
      levels: [0.5],
      encode: modelEncoder(1, { count: 0 }),
      range: { minBytes: 30_000, maxBytes: 30_010 },
      size: { width: 100, height: 100 },
      shrink: true,
      grow: true,
      shrinkFloor: null,
      pad: modelPad,
    });
    expect(narrow).toMatchObject({ ok: true, value: { kind: 'found' } });
    if (!narrow.ok || narrow.value.kind !== 'found') throw new Error('expected a file');
    expect(narrow.value.padding).toBeGreaterThan(0);
    expect(narrow.value.bytes.length).toBe(30_000);
  });

  it('pads instead of growing once it has shrunk, and returns small files when it cannot pad', async () => {
    // Too large at 1000 px, under the minimum at 900 px: growing back would not help.
    const between = await searchTarget({
      levels: [0.5],
      encode: modelEncoder(1, { count: 0 }),
      range: { minBytes: 240_000, maxBytes: 260_000 },
      size: { width: 1000, height: 1000 },
      shrink: true,
      grow: true,
      shrinkFloor: null,
      pad: modelPad,
    });
    expect(between).toMatchObject({ ok: true, value: { kind: 'found', size: { width: 900 } } });
    if (!between.ok || between.value.kind !== 'found') throw new Error('expected a file');
    expect(between.value.bytes.length).toBe(240_000);

    const unpadded = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: modelEncoder(0.1, { count: 0 }),
      range: { minBytes: 50_000, maxBytes: 60_000 },
      size: { width: 100, height: 100 },
      shrink: false,
      grow: false,
      shrinkFloor: FLOOR,
      pad: null,
    });
    expect(unpadded).toMatchObject({ ok: true, value: { kind: 'found', padding: 0, level: 0.95 } });
  });

  it('passes encoder failures through', async () => {
    const failing = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: async () => {
        await Promise.resolve();
        return err(new AppError('CANVAS_LIMIT'));
      },
      range: { minBytes: 0, maxBytes: 1000 },
      size: { width: 10, height: 10 },
      shrink: true,
      grow: true,
      shrinkFloor: FLOOR,
      pad: null,
    });
    expect(failing).toMatchObject({ ok: false, error: { code: 'CANVAS_LIMIT' } });

    const failure = err(new AppError('CANVAS_LIMIT'));
    for (const results of [
      // At the highest quality.
      [ok(new Uint8Array(10)), failure],
      // While halving between the lowest and the highest.
      [ok(new Uint8Array(10)), ok(new Uint8Array(1000)), failure],
    ]) {
      const outcome = await searchTarget({
        levels: QUALITY_LEVELS,
        encode: scripted(results),
        range: { minBytes: 0, maxBytes: 100 },
        size: { width: 10, height: 10 },
        shrink: false,
        grow: false,
        shrinkFloor: FLOOR,
        pad: null,
      });
      expect(outcome).toMatchObject({ ok: false, error: { code: 'CANVAS_LIMIT' } });
    }
  });
});

describe('the target search on a real JPEG encoder (libvips)', () => {
  const photo = readFixture(FIXTURES.photo);
  const libvips = async (size: Size, quality: number): Promise<Result<Uint8Array, AppError>> =>
    ok(
      new Uint8Array(
        await sharp(photo)
          .resize(size.width, size.height, { fit: 'fill' })
          .jpeg({ quality: Math.round(quality * 100) })
          .toBuffer(),
      ),
    );

  it('fits a photo under 50 KB at the highest quality that fits', async () => {
    const result = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: libvips,
      range: { minBytes: 0, maxBytes: 50_000 },
      size: { width: 1200, height: 900 },
      shrink: true,
      grow: false,
      shrinkFloor: FLOOR,
      pad: padJpegWithin,
    });
    if (!result.ok || result.value.kind !== 'found') throw new Error('expected a file');
    expect(result.value.bytes.length).toBeLessThanOrEqual(50_000);
    expect(result.value.level).toBeGreaterThanOrEqual(FLOOR);
    const next = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(result.value.level) + 1];
    if (next !== undefined) {
      const unwanted = await libvips(result.value.size, next);
      expect(unwanted.ok && unwanted.value.length).toBeGreaterThan(50_000);
    }
  });

  it('gives a tight limit fewer pixels at a decent quality, not every pixel at a poor one', async () => {
    const search = {
      levels: QUALITY_LEVELS,
      encode: libvips,
      range: { minBytes: 0, maxBytes: 20_000 },
      size: { width: 1200, height: 900 },
      shrink: true,
      grow: false,
      pad: padJpegWithin,
    } as const;
    const floored = await searchTarget({ ...search, shrinkFloor: FLOOR });
    const unfloored = await searchTarget({ ...search, shrinkFloor: null });
    if (!floored.ok || floored.value.kind !== 'found') throw new Error('expected a file');
    if (!unfloored.ok || unfloored.value.kind !== 'found') throw new Error('expected a file');
    // Without the floor the photo keeps 1200 × 900 at a quality far under 0.6 (0.3 with libvips).
    expect(unfloored.value.size.width).toBe(1200);
    expect(unfloored.value.level).toBeLessThan(FLOOR);
    expect(floored.value.level).toBeGreaterThanOrEqual(FLOOR);
    expect(floored.value.size.width).toBeLessThan(1200);
    expect(floored.value.bytes.length).toBeLessThanOrEqual(20_000);
  });

  it('meets an exam photo window at fixed dimensions, padding when needed', async () => {
    const result = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: libvips,
      range: { minBytes: 20 * 1024, maxBytes: 50_000 },
      size: { width: 200, height: 230 },
      shrink: false,
      grow: false,
      shrinkFloor: FLOOR,
      pad: padJpegWithin,
    });
    if (!result.ok || result.value.kind !== 'found') throw new Error('expected a file');
    const { bytes, size } = result.value;
    expect(size).toEqual({ width: 200, height: 230 });
    expect(bytes.length).toBeGreaterThanOrEqual(20 * 1024);
    expect(bytes.length).toBeLessThanOrEqual(50_000);
    expect(readJpegInfo(bytes)).toMatchObject({ width: 200, height: 230 });
    // Padding never changes the picture.
    const unpadded = await libvips(size, result.value.level);
    if (!unpadded.ok) throw new Error('encode failed');
    expect((await decodeWithSharp(bytes)).data).toEqual(
      (await decodeWithSharp(unpadded.value)).data,
    );
  });

  it('reports the smallest file when fixed dimensions cannot get small enough', async () => {
    const result = await searchTarget({
      levels: QUALITY_LEVELS,
      encode: libvips,
      range: { minBytes: 0, maxBytes: 3000 },
      size: { width: 1200, height: 900 },
      shrink: false,
      grow: false,
      shrinkFloor: FLOOR,
      pad: padJpegWithin,
    });
    expect(result).toMatchObject({ ok: true, value: { kind: 'too-large', encodes: 1 } });
    if (!result.ok || result.value.kind !== 'too-large') throw new Error('expected too-large');
    expect(result.value.smallest.bytes.length).toBeGreaterThan(3000);
  });
});
