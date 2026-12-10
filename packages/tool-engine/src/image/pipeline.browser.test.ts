import { describe, expect, it } from 'vitest';
import { detectFileKind } from '../core/detect';
import {
  decodeOrThrow,
  fetchFixture,
  nearestQuadrant,
  pixelAt,
  quadrantsOf,
  sizeOf,
  UPRIGHT,
} from '../test-support/browser';
import { FIXTURES, HUGE_SIZE, PATTERN_SIZE, PHOTO_SIZE } from '../test-support/fixtures';
import { canEncodeWebp } from './encode';
import { workingSize } from './geometry';
import { processImage, type ImageResult } from './pipeline';
import type { ImageJob } from './plan';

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

async function run(name: string, job: Partial<ImageJob>): Promise<ImageResult> {
  const result = await processImage(await decodeOrThrow(await fetchFixture(name)), {
    ...JOB,
    ...job,
  });
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe('the image pipeline', () => {
  it('resizes a photo to KB: under the limit, checked, without its metadata', async () => {
    const result = await run(FIXTURES.photo, {
      range: { minBytes: 0, maxBytes: 50_000 },
      dpi: 300,
    });
    expect(result.bytes.length).toBeLessThanOrEqual(50_000);
    expect(result).toMatchObject({
      format: 'jpeg',
      mime: 'image/jpeg',
      verdict: { ok: true, info: { hasMetadata: false, density: { x: 300, y: 300 } } },
    });
    expect(result.notices).not.toContain('padded');
  });

  it('makes an exam photo: turned upright, fixed size, enlarged and padded into the window', async () => {
    const result = await run(FIXTURES.orientation(6), {
      width: 200,
      height: 230,
      lockDimensions: true,
      allowUpscale: true,
      range: { minBytes: 20 * 1024, maxBytes: 50_000 },
    });
    expect(result.size).toEqual({ width: 200, height: 230 });
    expect(result.verdict.ok).toBe(true);
    expect(result.verdict.checks.map((check) => check.kind)).toEqual([
      'format',
      'bytes',
      'width',
      'height',
    ]);
    expect(result.notices).toEqual(['padded', 'upscaled']);
    const back = await decodeOrThrow(result.bytes);
    expect(quadrantsOf(back.image)).toEqual(UPRIGHT);
  });

  it('refuses to enlarge a small photo unless allowed', async () => {
    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    expect(await processImage(decoded, { ...JOB, width: 200, height: 230 })).toMatchObject({
      ok: false,
      error: {
        code: 'IMAGE_TOO_SMALL',
        details: { width: 60, height: 40, minWidth: 200, minHeight: 230 },
      },
    });
  });

  it('keeps only the cropped part, and white where a crop reaches past the edge', async () => {
    const quadrant = await run(FIXTURES.orientation(1), {
      crop: { x: 30, y: 0, width: 30, height: 20 },
    });
    expect(quadrant.size).toEqual({ width: 30, height: 20 });
    const back = await decodeOrThrow(quadrant.bytes);
    expect(new Set(Object.values(quadrantsOf(back.image)))).toEqual(new Set(['topRight']));

    // A zoomed-out crop: twice the image, centred, so the picture fills the middle.
    const zoomedOut = await run(FIXTURES.orientation(1), {
      crop: { x: -30, y: -20, width: 120, height: 80 },
    });
    const wide = (await decodeOrThrow(zoomedOut.bytes)).image;
    expect(sizeOf(wide)).toEqual({ width: 120, height: 80 });
    expect(
      pixelAt(wide, 5, 5)
        .slice(0, 3)
        .every((channel) => channel > 245),
    ).toBe(true);
    expect(
      pixelAt(wide, 115, 75)
        .slice(0, 3)
        .every((channel) => channel > 245),
    ).toBe(true);
    expect([
      nearestQuadrant(pixelAt(wide, 45, 30)),
      nearestQuadrant(pixelAt(wide, 75, 30)),
      nearestQuadrant(pixelAt(wide, 45, 50)),
      nearestQuadrant(pixelAt(wide, 75, 50)),
    ]).toEqual(['topLeft', 'topRight', 'bottomLeft', 'bottomRight']);
  });

  it('crops a turned photo where the box was drawn on it', async () => {
    // Turned a quarter clockwise, the 60 × 40 pattern is 40 × 60 and its bottom-left quadrant
    // is at the top left.
    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)), { turn: 6 });
    const result = await processImage(decoded, {
      ...JOB,
      crop: { x: 0, y: 0, width: 20, height: 30 },
    });
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.size).toEqual({ width: 20, height: 30 });
    const back = await decodeOrThrow(result.value.bytes);
    expect(new Set(Object.values(quadrantsOf(back.image)))).toEqual(new Set(['bottomLeft']));
  });

  it('converts formats once at the chosen quality and keeps transparency in PNG', async () => {
    const png = await run(FIXTURES.transparent, { format: 'png', dpi: 72 });
    expect(png).toMatchObject({ format: 'png', size: PATTERN_SIZE, verdict: { ok: true } });
    const kept = await decodeOrThrow(png.bytes);
    expect(pixelAt(kept.image, 10, 20)[3]).toBe(0);

    const white = await run(FIXTURES.transparent, { format: 'png', background: 'white' });
    expect(pixelAt((await decodeOrThrow(white.bytes)).image, 10, 20)).toEqual([255, 255, 255, 255]);

    const jpeg = await run(FIXTURES.transparent, { format: 'jpeg', quality: 0.5 });
    const flattened = (await decodeOrThrow(jpeg.bytes)).image;
    expect(
      pixelAt(flattened, 10, 20)
        .slice(0, 3)
        .every((channel) => channel > 245),
    ).toBe(true);
  });

  it('writes WebP where the browser can and JPEG with a notice where it cannot', async () => {
    // Fixed dimensions, so the result is about the format: free dimensions would also shrink the
    // photo rather than go under the quality floor (ADR-0070).
    const result = await run(FIXTURES.photo, {
      format: 'webp',
      range: { minBytes: 0, maxBytes: 40_000 },
      lockDimensions: true,
    });
    if (await canEncodeWebp()) {
      expect(result).toMatchObject({ format: 'webp', mime: 'image/webp', notices: [] });
      expect(detectFileKind(result.bytes)).toBe('webp');
    } else {
      expect(result).toMatchObject({ format: 'jpeg', notices: ['webp-fallback'] });
    }
    expect(result.bytes.length).toBeLessThanOrEqual(40_000);
  });

  it('reduces PNG colours to meet a limit, and recommends JPG when a PNG cannot get there', async () => {
    const signature = await run(FIXTURES.signature, {
      format: 'png',
      range: { minBytes: 0, maxBytes: 20_000 },
      lockDimensions: true,
    });
    expect(signature).toMatchObject({
      format: 'png',
      verdict: { ok: true },
      size: { width: 600, height: 240 },
    });
    expect(signature.bytes.length).toBeLessThanOrEqual(20_000);

    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    expect(
      await processImage(decoded, {
        ...JOB,
        format: 'png',
        // Even two colours over 1200 × 900 pixels take more than this.
        range: { minBytes: 0, maxBytes: 200 },
        lockDimensions: true,
      }),
    ).toMatchObject({ ok: false, error: { code: 'PNG_TARGET_UNREACHABLE' } });
  });

  it('names the smallest size reached when fixed dimensions cannot get under the limit', async () => {
    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const result = await processImage(decoded, {
      ...JOB,
      range: { minBytes: 0, maxBytes: 3000 },
      lockDimensions: true,
    });
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'TARGET_SIZE_UNREACHABLE', details: { targetKb: 3 } },
    });
    if (result.ok) throw new Error('expected a failure');
    expect(result.error.details?.smallestKb).toBeGreaterThan(3);
  });

  it('shrinks the picture when the dimensions are free, and says so', async () => {
    // Below what even the lowest quality gives at 1200 × 900 in every browser.
    const result = await run(FIXTURES.photo, { range: { minBytes: 0, maxBytes: 2500 } });
    expect(result.notices).toContain('resized');
    expect(result.size.width).toBeLessThan(PHOTO_SIZE.width);
    expect(result.verdict.ok).toBe(true);
  });

  it('says when a huge photo was made smaller to be processed, unless a size was asked for', async () => {
    const kept = await run(FIXTURES.huge, {});
    expect(kept.size).toEqual(workingSize(HUGE_SIZE));
    expect(kept.notices).toEqual(['reduced']);
    const sized = await run(FIXTURES.huge, { width: 1200 });
    expect(sized).toMatchObject({ size: { width: 1200, height: 800 }, notices: [] });
  });

  it('reports a DPI that WebP cannot store as a failed check', async () => {
    const result = await run(FIXTURES.orientation(1), { format: 'webp', dpi: 300 });
    if (result.format === 'webp') {
      expect(result.verdict.ok).toBe(false);
      expect(result.verdict.checks.find((check) => check.kind === 'dpi')).toMatchObject({
        ok: false,
        actual: null,
      });
    } else {
      expect(result.verdict.ok).toBe(true);
    }
  });

  it('refuses invalid jobs', async () => {
    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    expect(await processImage(decoded, { ...JOB, width: 0 })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});
