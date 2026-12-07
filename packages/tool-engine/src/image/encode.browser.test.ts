import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectFileKind } from '../core/detect';
import {
  decodeOrThrow,
  fetchFixture,
  pixelAt,
  quadrantsOf,
  sizeOf,
  UPRIGHT,
} from '../test-support/browser';
import { FIXTURES, PATTERN_SIZE } from '../test-support/fixtures';
import { createCanvas, encodeCanvas, fillWhite, readPixels, releaseCanvas } from './canvas';
import {
  canEncodeWebp,
  encodeLossy,
  encodePngLossless,
  encodePngWithUpng,
  finishImage,
} from './encode';
import { readJpegInfo } from './jpeg';
import { readPngInfo } from './png';

function bytesOf(
  result: { ok: true; value: Uint8Array } | { ok: false; error: { code: string } },
): Uint8Array {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('encoding a canvas', () => {
  it('writes JPEG and lossless PNG that decode back to the same picture', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(1)));
    const jpeg = bytesOf(await encodeLossy(image.canvas, 'jpeg', 0.92));
    expect(detectFileKind(jpeg)).toBe('jpeg');
    expect(quadrantsOf((await decodeOrThrow(jpeg)).image)).toEqual(UPRIGHT);

    const png = bytesOf(await encodePngLossless(image.canvas));
    expect(detectFileKind(png)).toBe('png');
    const back = await decodeOrThrow(png);
    expect(readPixels(back.image).data).toEqual(readPixels(image).data);
  });

  it('makes smaller JPEG files at lower quality', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const low = bytesOf(await encodeLossy(image.canvas, 'jpeg', 0.3));
    const high = bytesOf(await encodeLossy(image.canvas, 'jpeg', 0.9));
    expect(low.length).toBeLessThan(high.length);
  });

  it('encodes WebP exactly where the browser says it can', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.webpLossy));
    const encoded = bytesOf(await encodeLossy(image.canvas, 'webp', 0.8));
    expect(detectFileKind(encoded)).toBe((await canEncodeWebp()) ? 'webp' : 'png');
  });

  it('finishes canvas output with the density and no metadata', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.signature));
    const jpeg = finishImage(bytesOf(await encodeLossy(image.canvas, 'jpeg', 0.85)), 'jpeg', 300);
    expect(readJpegInfo(jpeg ?? new Uint8Array())).toMatchObject({
      density: { x: 300, y: 300 },
      hasMetadata: false,
    });
    const png = finishImage(bytesOf(await encodePngLossless(image.canvas)), 'png', 200);
    expect(readPngInfo(png ?? new Uint8Array())).toMatchObject({
      density: { x: 200, y: 200 },
      hasMetadata: false,
    });
    expect(sizeOf((await decodeOrThrow(png ?? new Uint8Array())).image)).toEqual(sizeOf(image));
  });

  it('writes palette PNGs with UPNG.js that browsers open', async () => {
    const { image } = await decodeOrThrow(await fetchFixture(FIXTURES.webpLossless));
    const pixels = readPixels(image);
    const palette = encodePngWithUpng(
      { data: pixels.data, width: pixels.width, height: pixels.height },
      8,
    );
    expect(readPngInfo(palette)?.colorType).toBe(3);
    const back = await decodeOrThrow(palette);
    expect(sizeOf(back.image)).toEqual(PATTERN_SIZE);
    expect(quadrantsOf(back.image)).toEqual(UPRIGHT);
  });
});

describe('canvas helpers', () => {
  it('refuse sizes no browser can allocate and empty canvases', async () => {
    for (const size of [
      { width: 5000, height: 5000 },
      { width: 0, height: 10 },
      { width: 10.5, height: 10 },
    ]) {
      expect(createCanvas(size)).toMatchObject({ ok: false, error: { code: 'CANVAS_LIMIT' } });
    }
    const pair = createCanvas({ width: 4, height: 4 });
    if (!pair.ok) throw new Error(pair.error.code);
    releaseCanvas(pair.value.canvas);
    expect(await encodeCanvas(pair.value.canvas, 'image/png')).toMatchObject({
      ok: false,
      error: { code: 'CANVAS_LIMIT' },
    });
  });

  it('use canvas elements where OffscreenCanvas is missing', async () => {
    vi.stubGlobal('OffscreenCanvas', undefined);
    const pair = createCanvas({ width: 4, height: 3 }, { readback: true });
    if (!pair.ok) throw new Error(pair.error.code);
    expect(pair.value.canvas).toBeInstanceOf(HTMLCanvasElement);
    fillWhite(pair.value.context, { width: 4, height: 3 });
    expect(pixelAt(pair.value, 3, 2)).toEqual([255, 255, 255, 255]);
    const encoded = await encodeCanvas(pair.value.canvas, 'image/jpeg', 0.9);
    expect(encoded.ok && detectFileKind(encoded.value.bytes)).toBe('jpeg');
    releaseCanvas(pair.value.canvas);
    expect(await encodeCanvas(pair.value.canvas, 'image/png')).toMatchObject({
      ok: false,
      error: { code: 'CANVAS_LIMIT' },
    });
  });
});
