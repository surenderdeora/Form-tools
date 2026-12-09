import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { outputFormat, planOutput, type ImageJob } from './plan';

const JOB: ImageJob = {
  crop: null,
  width: null,
  height: null,
  fit: 'cover',
  format: 'jpeg',
  range: null,
  quality: 0.9,
  lockDimensions: false,
  allowUpscale: false,
  dpi: null,
  background: 'keep',
};

const PHOTO = { width: 4000, height: 3000 };
const WORKING = { width: 2000, height: 1500 };

describe('planning the output', () => {
  it('keeps the working size without dimensions, and says when the original was larger', () => {
    expect(planOutput(PHOTO, WORKING, JOB)).toEqual({
      ok: true,
      value: {
        render: { region: { x: 0, y: 0, ...WORKING }, fit: 'cover', flatten: true },
        size: WORKING,
        upscaled: false,
        reduced: true,
      },
    });
    // At its own size, a photo no larger than the working size keeps every pixel.
    expect(planOutput(WORKING, WORKING, JOB)).toMatchObject({ value: { reduced: false } });
    // A size asked for is not a reduction, nor is a crop shown at the original's own pixels.
    expect(planOutput(PHOTO, WORKING, { ...JOB, width: 300 })).toMatchObject({
      value: { reduced: false },
    });
    const crop = { x: 10, y: 10, width: 100, height: 80 };
    expect(planOutput(PHOTO, PHOTO, { ...JOB, crop })).toMatchObject({
      value: { size: { width: 100, height: 80 }, reduced: false },
    });
    expect(planOutput(PHOTO, WORKING, { ...JOB, crop })).toMatchObject({
      value: { size: { width: 50, height: 40 }, reduced: true },
    });
  });

  it('follows the aspect ratio of the crop when one side is given', () => {
    const crop = { x: 1000, y: 500, width: 1200, height: 1600 };
    const planned = planOutput(PHOTO, WORKING, { ...JOB, crop, width: 300 });
    expect(planned).toMatchObject({
      ok: true,
      value: {
        // The crop in working pixels: half of everything.
        render: { region: { x: 500, y: 250, width: 600, height: 800 } },
        size: { width: 300, height: 400 },
      },
    });
    expect(planOutput(PHOTO, WORKING, { ...JOB, crop, height: 200 })).toMatchObject({
      value: { size: { width: 150, height: 200 } },
    });
  });

  it('flattens JPEG always and other formats on request', () => {
    const flatten = (job: Partial<ImageJob>): unknown => {
      const planned = planOutput(PHOTO, WORKING, { ...JOB, ...job });
      return planned.ok && planned.value.render.flatten;
    };
    expect(flatten({ format: 'jpeg', background: 'keep' })).toBe(true);
    expect(flatten({ format: 'png', background: 'keep' })).toBe(false);
    expect(flatten({ format: 'webp', background: 'white' })).toBe(true);
  });

  it('refuses to enlarge unless allowed, measured against the original pixels', () => {
    const small = { width: 150, height: 170 };
    const job = { ...JOB, width: 200, height: 230 };
    expect(planOutput(small, small, job)).toMatchObject({
      ok: false,
      error: {
        code: 'IMAGE_TOO_SMALL',
        details: { width: 150, height: 170, minWidth: 200, minHeight: 230 },
      },
    });
    expect(planOutput(small, small, { ...job, allowUpscale: true })).toMatchObject({
      ok: true,
      value: { upscaled: true },
    });
    // A huge photo reduced for working is not enlarged by an output smaller than the original.
    expect(planOutput(PHOTO, WORKING, { ...JOB, width: 3000 })).toMatchObject({
      ok: true,
      value: { size: { width: 3000, height: 2250 }, upscaled: false },
    });
    // Covering a portrait output from a landscape crop uses only the middle of it.
    expect(
      planOutput(
        { width: 300, height: 200 },
        { width: 300, height: 200 },
        { ...JOB, width: 200, height: 230 },
      ),
    ).toMatchObject({
      ok: false,
      error: { code: 'IMAGE_TOO_SMALL' },
    });
  });

  it('refuses values out of range', () => {
    const invalid: Partial<ImageJob>[] = [
      { width: 0 },
      { height: 10_001 },
      { width: 12.5 },
      { quality: 1.5 },
      { quality: Number.NaN },
      { dpi: 0 },
      { range: { minBytes: 100, maxBytes: 50 } },
      { range: { minBytes: -1, maxBytes: 50 } },
      { range: { minBytes: 0, maxBytes: 0 } },
      { crop: { x: 5000, y: 0, width: 10, height: 10 } },
    ];
    for (const job of invalid) {
      expect(planOutput(PHOTO, WORKING, { ...JOB, ...job })).toMatchObject({
        ok: false,
        error: { code: 'INPUT_INVALID' },
      });
    }
    expect(
      planOutput(PHOTO, WORKING, {
        ...JOB,
        range: { minBytes: 20_480, maxBytes: Number.POSITIVE_INFINITY },
      }),
    ).toMatchObject({ ok: true });
  });

  it('maps any usable crop inside the working image proportionally', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3999 }),
        fc.integer({ min: 0, max: 2999 }),
        fc.integer({ min: 1, max: 4000 }),
        fc.integer({ min: 1, max: 3000 }),
        (x, y, width, height) => {
          const planned = planOutput(PHOTO, WORKING, { ...JOB, crop: { x, y, width, height } });
          if (!planned.ok) return false;
          const { region } = planned.value.render;
          return (
            region.x === x / 2 &&
            region.y === y / 2 &&
            region.width === width / 2 &&
            region.height === height / 2 &&
            planned.value.size.width === Math.max(1, Math.round(width / 2))
          );
        },
      ),
    );
  });
});

describe('choosing the output format', () => {
  it('falls back from WebP to JPEG only where WebP cannot be encoded', () => {
    expect(outputFormat('webp', false)).toEqual({ format: 'jpeg', fellBack: true });
    expect(outputFormat('webp', true)).toEqual({ format: 'webp', fellBack: false });
    expect(outputFormat('png', false)).toEqual({ format: 'png', fellBack: false });
  });
});
