import { describe, expect, it } from 'vitest';
import { TARGET_SEARCH } from '@formtools/shared/constants';
import { detectFileKind } from '../core/detect';
import {
  decodeOrThrow,
  fetchFixture,
  pixelAt,
  quadrantsOf,
  sizeOf,
  UPRIGHT,
} from '../test-support/browser';
import { FIXTURES, PATTERN_SIZE, PHOTO_SIZE } from '../test-support/fixtures';
import { releaseCanvas } from './canvas';
import { encodeLossyToTarget } from './compress';
import { canEncodeWebp } from './encode';
import { RenderCache, renderAt, type RenderPlan } from './render';
import { checkImage } from './verdict';

function wholeImage(
  size: { width: number; height: number },
  plan: Partial<RenderPlan> = {},
): RenderPlan {
  return { region: { x: 0, y: 0, ...size }, fit: 'cover', flatten: true, ...plan };
}

function isWhite(rgba: readonly number[]): boolean {
  return rgba.slice(0, 3).every((channel) => channel >= 250) && rgba[3] === 255;
}

describe('rendering the working image', () => {
  it('crops the middle to cover, adds white bars to contain and stretches to fill', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    const cover = renderAt(image, wholeImage(PATTERN_SIZE), { width: 30, height: 30 });
    if (!cover.ok) throw new Error(cover.error.code);
    expect(quadrantsOf(cover.value)).toEqual(UPRIGHT);

    const contain = renderAt(image, wholeImage(PATTERN_SIZE, { fit: 'contain' }), {
      width: 60,
      height: 60,
    });
    if (!contain.ok) throw new Error(contain.error.code);
    expect(isWhite(pixelAt(contain.value, 30, 3))).toBe(true);
    expect(isWhite(pixelAt(contain.value, 30, 56))).toBe(true);
    expect(isWhite(pixelAt(contain.value, 15, 20))).toBe(false);

    const fill = renderAt(image, wholeImage(PATTERN_SIZE, { fit: 'fill' }), {
      width: 20,
      height: 80,
    });
    if (!fill.ok) throw new Error(fill.error.code);
    expect(quadrantsOf(fill.value)).toEqual(UPRIGHT);
  });

  it('shows only the chosen region and keeps transparency unless told to flatten', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    // The top-right quadrant alone.
    const region = renderAt(
      image,
      { region: { x: 30, y: 0, width: 30, height: 20 }, fit: 'cover', flatten: true },
      {
        width: 15,
        height: 10,
      },
    );
    if (!region.ok) throw new Error(region.error.code);
    expect(quadrantsOf(region.value)).toEqual({
      topLeft: 'topRight',
      topRight: 'topRight',
      bottomLeft: 'topRight',
      bottomRight: 'topRight',
    });

    const transparent = await decodeOrThrow(await fetchFixture(FIXTURES.transparent));
    const kept = renderAt(
      transparent.image,
      wholeImage(PATTERN_SIZE, { flatten: false }),
      PATTERN_SIZE,
    );
    const flat = renderAt(transparent.image, wholeImage(PATTERN_SIZE), PATTERN_SIZE);
    if (!kept.ok || !flat.ok) throw new Error('render failed');
    expect(pixelAt(kept.value, 10, 20)[3]).toBe(0);
    expect(isWhite(pixelAt(flat.value, 10, 20))).toBe(true);
  });

  it('shrinks a huge image in halving steps and refuses impossible sizes', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.huge));
    const small = renderAt(image, wholeImage(sizeOf(image)), { width: 400, height: 267 });
    if (!small.ok) throw new Error(small.error.code);
    // The dark block covers the top-left tenth.
    expect(
      pixelAt(small.value, 20, 13)
        .slice(0, 3)
        .every((channel) => channel < 80),
    ).toBe(true);
    expect(
      pixelAt(small.value, 300, 200)
        .slice(0, 3)
        .every((channel) => channel > 150),
    ).toBe(true);
    expect(renderAt(image, wholeImage(sizeOf(image)), { width: 5000, height: 5000 })).toMatchObject(
      {
        ok: false,
        error: { code: 'CANVAS_LIMIT' },
      },
    );
    releaseCanvas(image.canvas);
  });

  it('keeps one rendering per size', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    const cache = new RenderCache(image, wholeImage(PATTERN_SIZE));
    const first = cache.at({ width: 30, height: 20 });
    const again = cache.at({ width: 30, height: 20 });
    expect(first.ok && again.ok && first.value === again.value).toBe(true);
    const other = cache.at({ width: 20, height: 30 });
    expect(other.ok && first.ok && other.value !== first.value).toBe(true);
    // The replaced rendering was released.
    expect(first.ok && first.value.canvas.width).toBe(0);
    expect(cache.at({ width: 0, height: 0 })).toMatchObject({
      ok: false,
      error: { code: 'CANVAS_LIMIT' },
    });
    cache.release();
    expect(other.ok && other.value.canvas.width).toBe(0);
  });
});

describe('encoding to a target size with the browser encoder', () => {
  it('fits a photo under 50 KB and the file passes its own verdict', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const result = await encodeLossyToTarget(image, wholeImage(PHOTO_SIZE), {
      format: 'jpeg',
      range: { minBytes: 0, maxBytes: 50_000 },
      size: PHOTO_SIZE,
      shrink: true,
      grow: false,
      dpi: 200,
    });
    if (!result.ok || result.value.kind !== 'found') throw new Error('expected a file');
    const verdict = checkImage(result.value.bytes, {
      formats: ['jpeg'],
      range: { minBytes: 0, maxBytes: 50_000 },
      width: result.value.size.width,
      height: result.value.size.height,
      dpi: 200,
    });
    expect(verdict).toMatchObject({ ok: true, value: { ok: true, info: { hasMetadata: false } } });
  });

  it('meets a 20–50 KB window at 200 × 230 px, padding a plain picture', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    const range = { minBytes: 20 * 1024, maxBytes: 50_000 };
    const result = await encodeLossyToTarget(image, wholeImage(PATTERN_SIZE), {
      format: 'jpeg',
      range,
      size: { width: 200, height: 230 },
      shrink: false,
      grow: false,
      dpi: null,
    });
    if (!result.ok || result.value.kind !== 'found') throw new Error('expected a file');
    // Four flat colours compress far below 20 KB, so the minimum is reached by padding.
    expect(result.value.padding).toBeGreaterThan(0);
    expect(
      checkImage(result.value.bytes, {
        formats: ['jpeg'],
        range,
        width: 200,
        height: 230,
        dpi: null,
      }),
    ).toMatchObject({
      ok: true,
      value: { ok: true },
    });
    const back = await decodeOrThrow(result.value.bytes);
    expect(quadrantsOf(back.image)).toEqual(UPRIGHT);
  });

  it('gives a tight limit fewer pixels at the floor quality or above, unless the size is fixed', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const target = {
      format: 'jpeg',
      range: { minBytes: 0, maxBytes: 25_000 },
      size: PHOTO_SIZE,
      grow: false,
      dpi: null,
    } as const;
    const free = await encodeLossyToTarget(image, wholeImage(PHOTO_SIZE), {
      ...target,
      shrink: true,
    });
    if (!free.ok || free.value.kind !== 'found') throw new Error('expected a file');
    expect(free.value.level).toBeGreaterThanOrEqual(TARGET_SEARCH.shrinkFloorQuality);
    expect(free.value.size.width).toBeLessThan(PHOTO_SIZE.width);
    expect(free.value.bytes.length).toBeLessThanOrEqual(25_000);
    // Fixed dimensions keep every pixel and go under the floor instead.
    const fixed = await encodeLossyToTarget(image, wholeImage(PHOTO_SIZE), {
      ...target,
      shrink: false,
    });
    if (!fixed.ok || fixed.value.kind !== 'found') throw new Error('expected a file');
    expect(fixed.value.size).toEqual(PHOTO_SIZE);
    expect(fixed.value.level).toBeLessThan(TARGET_SEARCH.shrinkFloorQuality);
  });

  it('reports the smallest file when fixed dimensions cannot get small enough', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const result = await encodeLossyToTarget(image, wholeImage(PHOTO_SIZE), {
      format: 'jpeg',
      range: { minBytes: 0, maxBytes: 3000 },
      size: PHOTO_SIZE,
      shrink: false,
      grow: false,
      dpi: null,
    });
    if (!result.ok || result.value.kind !== 'too-large') throw new Error('expected too-large');
    expect(result.value.smallest.bytes.length).toBeGreaterThan(3000);
  });

  it('writes WebP within the limit where the browser can encode it', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const target = {
      format: 'webp',
      range: { minBytes: 0, maxBytes: 30_000 },
      size: PHOTO_SIZE,
      shrink: true,
      grow: false,
      dpi: null,
    } as const;
    const result = await encodeLossyToTarget(image, wholeImage(PHOTO_SIZE), target);
    if (await canEncodeWebp()) {
      if (!result.ok || result.value.kind !== 'found') throw new Error('expected a file');
      expect(detectFileKind(result.value.bytes)).toBe('webp');
      expect(result.value.bytes.length).toBeLessThanOrEqual(30_000);
    } else {
      // Callers check canEncodeWebp() first; a browser that returns PNG instead is an error here.
      expect(result).toMatchObject({ ok: false, error: { code: 'PROCESSING_FAILED' } });
    }
  });

  it('passes canvas failures through', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    const result = await encodeLossyToTarget(image, wholeImage(PATTERN_SIZE), {
      format: 'jpeg',
      range: { minBytes: 0, maxBytes: 50_000 },
      size: { width: 5000, height: 5000 },
      shrink: false,
      grow: false,
      dpi: null,
    });
    expect(result).toMatchObject({ ok: false, error: { code: 'CANVAS_LIMIT' } });
  });
});
