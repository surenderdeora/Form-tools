import { CANVAS_LIMITS, TARGET_SEARCH } from '@formtools/shared/constants';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  area,
  clipCrop,
  downscaleSteps,
  growStep,
  isUsableCrop,
  placement,
  resolveSize,
  scaleSize,
  shrinkStep,
  workingSize,
} from './geometry';

const sizeArbitrary = fc.record({
  width: fc.integer({ min: 1, max: 20_000 }),
  height: fc.integer({ min: 1, max: 20_000 }),
});

describe('working size', () => {
  it('stays within the canvas limits, keeps the shape and leaves small images alone', () => {
    fc.assert(
      fc.property(sizeArbitrary, (size) => {
        const result = workingSize(size);
        const fits =
          Math.max(result.width, result.height) <= CANVAS_LIMITS.workingMaxSide &&
          area(result) <= CANVAS_LIMITS.maxPixels;
        const untouched =
          Math.max(size.width, size.height) > CANVAS_LIMITS.workingMaxSide ||
          area(size) > CANVAS_LIMITS.maxPixels ||
          result === size;
        const aspectKept =
          Math.abs(result.width / result.height - size.width / size.height) <=
          (size.width / size.height) * (1 / Math.min(result.width, result.height) + 0.001) +
            1 / result.height;
        return fits && untouched && aspectKept;
      }),
    );
  });
});

describe('downscale steps', () => {
  it('halves towards the target and ends on it exactly', () => {
    fc.assert(
      fc.property(sizeArbitrary, sizeArbitrary, (from, to) => {
        const steps = downscaleSteps(from, to);
        const last = steps.at(-1);
        if (last?.width !== to.width || last.height !== to.height) return false;
        let previous = from;
        for (const step of steps.slice(0, -1)) {
          if (step.width < to.width || step.height < to.height) return false;
          if (step.width !== Math.ceil(previous.width / 2)) return false;
          previous = step;
        }
        return true;
      }),
    );
    expect(downscaleSteps({ width: 4000, height: 3000 }, { width: 200, height: 150 })).toEqual([
      { width: 2000, height: 1500 },
      { width: 1000, height: 750 },
      { width: 500, height: 375 },
      { width: 250, height: 188 },
      { width: 200, height: 150 },
    ]);
    expect(downscaleSteps({ width: 400, height: 300 }, { width: 200, height: 150 })).toEqual([
      { width: 200, height: 150 },
    ]);
    expect(downscaleSteps({ width: 100, height: 100 }, { width: 300, height: 300 })).toEqual([
      { width: 300, height: 300 },
    ]);
  });
});

describe('sizes and placement', () => {
  it('fills in a missing dimension from the aspect ratio', () => {
    const source = { width: 1200, height: 900 };
    expect(resolveSize(source, 200, 230)).toEqual({ width: 200, height: 230 });
    expect(resolveSize(source, 400, null)).toEqual({ width: 400, height: 300 });
    expect(resolveSize(source, null, 300)).toEqual({ width: 400, height: 300 });
    expect(resolveSize(source, null, null)).toBe(source);
    expect(resolveSize({ width: 1000, height: 1 }, 10, null)).toEqual({ width: 10, height: 1 });
    expect(scaleSize({ width: 3, height: 1 }, 0.1)).toEqual({ width: 1, height: 1 });
  });

  it('covers by cropping the middle, contains by centring, fills by stretching', () => {
    fc.assert(
      fc.property(sizeArbitrary, sizeArbitrary, (source, output) => {
        const cover = placement(source, output, 'cover');
        const coverInside =
          cover.source.x >= -1e-9 &&
          cover.source.y >= -1e-9 &&
          cover.source.x + cover.source.width <= source.width + 1e-6 &&
          cover.source.y + cover.source.height <= source.height + 1e-6;
        const coverAspect =
          Math.abs(cover.source.width / cover.source.height - output.width / output.height) <=
          1e-6 * (output.width / output.height);
        const contain = placement(source, output, 'contain');
        const containInside =
          contain.target.x >= 0 &&
          contain.target.y >= 0 &&
          contain.target.x + contain.target.width <= output.width &&
          contain.target.y + contain.target.height <= output.height &&
          (contain.target.width === output.width || contain.target.height === output.height);
        const fill = placement(source, output, 'fill');
        return (
          coverInside &&
          coverAspect &&
          containInside &&
          fill.target.width === output.width &&
          fill.source.width === source.width
        );
      }),
    );
    expect(
      placement({ width: 400, height: 100 }, { width: 140, height: 60 }, 'contain').target,
    ).toEqual({
      x: 0,
      y: 12,
      width: 140,
      height: 35,
    });
    expect(
      placement({ width: 100, height: 400 }, { width: 140, height: 60 }, 'contain').target,
    ).toEqual({
      x: 62,
      y: 0,
      width: 15,
      height: 60,
    });
    expect(
      placement({ width: 100, height: 400 }, { width: 200, height: 200 }, 'cover').source,
    ).toEqual({
      x: 0,
      y: 150,
      width: 100,
      height: 100,
    });
  });

  it('clips a crop that reaches outside the image', () => {
    const image = { width: 100, height: 80 };
    const target = { x: 0, y: 0, width: 200, height: 200 };
    expect(clipCrop({ x: -50, y: -20, width: 200, height: 200 }, image, target)).toEqual({
      source: { x: 0, y: 0, width: 100, height: 80 },
      target: { x: 50, y: 20, width: 100, height: 80 },
    });
    expect(clipCrop({ x: 10, y: 10, width: 50, height: 50 }, image, target)?.target).toEqual(
      target,
    );
    expect(clipCrop({ x: 150, y: 0, width: 20, height: 20 }, image, target)).toBeNull();
    expect(isUsableCrop({ x: -10, y: -10, width: 20, height: 20 }, image)).toBe(true);
    expect(isUsableCrop({ x: 100, y: 0, width: 20, height: 20 }, image)).toBe(false);
    expect(isUsableCrop({ x: 0, y: 0, width: 0.5, height: 20 }, image)).toBe(false);
    expect(isUsableCrop({ x: Number.NaN, y: 0, width: 5, height: 20 }, image)).toBe(false);
    expect(isUsableCrop({ x: -30, y: 0, width: 20, height: 20 }, image)).toBe(false);
  });

  it('shrinks by the search step down to the minimum side and grows within the limits', () => {
    expect(shrinkStep({ width: 200, height: 100 })).toEqual({ width: 180, height: 90 });
    expect(shrinkStep({ width: 200, height: TARGET_SEARCH.minSide })).toBeNull();
    expect(growStep({ width: 1, height: 1 })).toEqual({ width: 2, height: 2 });
    expect(growStep({ width: 180, height: 90 })).toEqual({ width: 200, height: 100 });
    expect(growStep({ width: 4000, height: 10 })).toBeNull();
    expect(growStep({ width: 3800, height: 3800 })).toBeNull();
  });
});
