import { describe, expect, it } from 'vitest';
import { concatBytes } from '../core/bytes';
import {
  decodeOrThrow,
  fetchFixture,
  imageElementDecodes,
  pixelAt,
  quadrantsOf,
  sizeOf,
  UPRIGHT,
  type Quadrant,
} from '../test-support/browser';
import { pngChunk } from '../test-support/bytes';
import { FIXTURES, HUGE_SIZE, PATTERN_SIZE, PHOTO_SIZE } from '../test-support/fixtures';
import { plainBytes, releaseCanvas } from './canvas';
import { browserAppliesOrientation, decodeImage, drawUpright } from './decode';
import { workingSize } from './geometry';
import { setJpegOrientation, stripJpegMetadata } from './jpeg';
import { ORIENTATIONS, orientedSize, type Orientation } from './orientation';

function isDark(rgba: readonly number[]): boolean {
  return (rgba[0] ?? 255) < 80 && (rgba[1] ?? 255) < 80 && (rgba[2] ?? 255) < 80;
}

function isLight(rgba: readonly number[]): boolean {
  return (rgba[0] ?? 0) > 150 && (rgba[1] ?? 0) > 150 && (rgba[2] ?? 0) > 150;
}

describe('decoding photos the right way up', () => {
  it.each(ORIENTATIONS)('shows Exif orientation %i upright', async (orientation) => {
    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.orientation(orientation)));
    expect(sizeOf(decoded.image)).toEqual(PATTERN_SIZE);
    expect(decoded.original).toMatchObject(PATTERN_SIZE);
    expect(decoded.info?.orientation).toBe(orientation);
    expect(quadrantsOf(decoded.image)).toEqual(UPRIGHT);
  });

  it.each(ORIENTATIONS)('turns stored pixels for orientation %i itself', async (orientation) => {
    // Without the Exif header the browser leaves the stored layout alone, so the turn is ours.
    const stored = stripJpegMetadata(await fetchFixture(FIXTURES.orientation(orientation)));
    if (stored === null) throw new Error('strip failed');
    const bitmap = await createImageBitmap(new Blob([plainBytes(stored)], { type: 'image/jpeg' }));
    const upright = drawUpright(bitmap, orientation, orientedSize(bitmap, orientation));
    bitmap.close();
    if (!upright.ok) throw new Error(upright.error.code);
    expect(sizeOf(upright.value)).toEqual(PATTERN_SIZE);
    expect(quadrantsOf(upright.value)).toEqual(UPRIGHT);
  });

  it('measures whether createImageBitmap applies Exif orientation', async () => {
    const turned = await fetchFixture(FIXTURES.orientation(6));
    const bitmap = await createImageBitmap(new Blob([plainBytes(turned)], { type: 'image/jpeg' }));
    // Stored 40 × 60; a browser that applies the tag returns the displayed 60 × 40.
    expect(await browserAppliesOrientation()).toBe(bitmap.width === PATTERN_SIZE.width);
    bitmap.close();
  });
});

describe('turning photos as people ask', () => {
  /** quadrantsOf() of the upright pattern after each turn, written out by hand. */
  const TURNED: readonly (readonly [Orientation, Readonly<Record<Quadrant, Quadrant>>])[] = [
    [
      6,
      {
        topLeft: 'bottomLeft',
        topRight: 'topLeft',
        bottomLeft: 'bottomRight',
        bottomRight: 'topRight',
      },
    ],
    [
      8,
      {
        topLeft: 'topRight',
        topRight: 'bottomRight',
        bottomLeft: 'topLeft',
        bottomRight: 'bottomLeft',
      },
    ],
    [
      3,
      {
        topLeft: 'bottomRight',
        topRight: 'bottomLeft',
        bottomLeft: 'topRight',
        bottomRight: 'topLeft',
      },
    ],
    [
      2,
      {
        topLeft: 'topRight',
        topRight: 'topLeft',
        bottomLeft: 'bottomRight',
        bottomRight: 'bottomLeft',
      },
    ],
    [
      4,
      {
        topLeft: 'bottomLeft',
        topRight: 'bottomRight',
        bottomLeft: 'topLeft',
        bottomRight: 'topRight',
      },
    ],
    [
      5,
      {
        topLeft: 'topLeft',
        topRight: 'bottomLeft',
        bottomLeft: 'topRight',
        bottomRight: 'bottomRight',
      },
    ],
  ];

  it.each(ORIENTATIONS)('turns a photo tagged %i after making it upright', async (tag) => {
    const bytes = await fetchFixture(FIXTURES.orientation(tag));
    for (const [turn, quadrants] of TURNED) {
      const decoded = await decodeOrThrow(bytes, { turn });
      const size = orientedSize(PATTERN_SIZE, turn);
      expect(sizeOf(decoded.image)).toEqual(size);
      expect(decoded.original).toMatchObject(size);
      expect(quadrantsOf(decoded.image)).toEqual(quadrants);
      releaseCanvas(decoded.image.canvas);
    }
  });

  it('turns huge photos while reducing them', async () => {
    const tagged = setJpegOrientation(await fetchFixture(FIXTURES.huge), 6);
    if (tagged === null) throw new Error('tagging failed');
    // Upright the photo is turned a quarter clockwise; turned back, it is as stored.
    const back = await decodeOrThrow(tagged, { turn: 8 });
    const reduced = workingSize(HUGE_SIZE);
    expect(sizeOf(back.image)).toEqual(reduced);
    expect(back.original).toMatchObject(HUGE_SIZE);
    expect(isDark(pixelAt(back.image, 100, 100))).toBe(true);
    expect(isLight(pixelAt(back.image, reduced.width - 100, 100))).toBe(true);
    releaseCanvas(back.image.canvas);
  });
});

describe('decoding every supported format', () => {
  it.each([
    FIXTURES.cmyk,
    FIXTURES.webpLossy,
    FIXTURES.webpLossless,
    FIXTURES.gif,
    FIXTURES.bmp,
    FIXTURES.pngDensity,
    FIXTURES.density,
  ])('shows %s as the test pattern', async (name) => {
    const decoded = await decodeOrThrow(await fetchFixture(name));
    expect(sizeOf(decoded.image)).toEqual(PATTERN_SIZE);
    expect(quadrantsOf(decoded.image)).toEqual(UPRIGHT);
  });

  it('keeps greyscale grey and transparency transparent', async () => {
    const grey = await decodeOrThrow(await fetchFixture(FIXTURES.grayscale));
    const [red, green, blue] = pixelAt(grey.image, 10, 10);
    expect(Math.max(Math.abs(red - green), Math.abs(green - blue))).toBeLessThanOrEqual(2);

    const transparent = await decodeOrThrow(await fetchFixture(FIXTURES.transparent));
    expect(pixelAt(transparent.image, 10, 20)[3]).toBe(0);
    expect(pixelAt(transparent.image, 50, 20)).toEqual([30, 30, 220, 255]);

    const webp = await decodeOrThrow(await fetchFixture(FIXTURES.webpAlpha));
    expect(pixelAt(webp.image, 10, 10)[3]).toBe(0);
    expect(quadrantsOf(webp.image)).toMatchObject({
      topRight: 'topRight',
      bottomRight: 'bottomRight',
    });
  });

  it('decodes single-pixel images and a progressive photo', async () => {
    for (const name of [FIXTURES.tinyPng, FIXTURES.tinyJpeg]) {
      expect(sizeOf((await decodeOrThrow(await fetchFixture(name))).image)).toEqual({
        width: 1,
        height: 1,
      });
    }
    const progressive = await decodeOrThrow(await fetchFixture(FIXTURES.progressive));
    expect(sizeOf(progressive.image)).toEqual(PHOTO_SIZE);
    expect(progressive.info?.progressive).toBe(true);
  });

  it('opens AVIF where the browser can and names other formats where it cannot', async () => {
    const avif = await fetchFixture(FIXTURES.avif);
    const result = await decodeImage(avif);
    if (await imageElementDecodes(avif, 'image/avif')) {
      if (!result.ok) throw new Error(result.error.code);
      expect(quadrantsOf(result.value.image)).toEqual(UPRIGHT);
    } else {
      expect(result).toMatchObject({
        ok: false,
        error: { code: 'FILE_TYPE_UNSUPPORTED', details: { accepted: 'JPG, PNG, WebP' } },
      });
    }
  });
});

describe('decoding huge photos', () => {
  it('reduces them to the working size, turned or not', async () => {
    const huge = await fetchFixture(FIXTURES.huge);
    const plain = await decodeOrThrow(huge);
    const reduced = workingSize(HUGE_SIZE);
    expect(sizeOf(plain.image)).toEqual(reduced);
    expect(plain.original).toMatchObject(HUGE_SIZE);
    // A dark block fills the top-left tenth of the photo.
    expect(isDark(pixelAt(plain.image, 100, 100))).toBe(true);
    expect(isLight(pixelAt(plain.image, reduced.width - 100, 100))).toBe(true);
    releaseCanvas(plain.image.canvas);

    const tagged = setJpegOrientation(huge, 6);
    if (tagged === null) throw new Error('tagging failed');
    const turned = await decodeOrThrow(tagged);
    expect(sizeOf(turned.image)).toEqual({ width: reduced.height, height: reduced.width });
    // Turned a quarter clockwise, the block moves to the top right.
    expect(isDark(pixelAt(turned.image, reduced.height - 100, 100))).toBe(true);
    expect(isLight(pixelAt(turned.image, 100, 100))).toBe(true);
    releaseCanvas(turned.image.canvas);
  });

  it('shrinks in halving steps when drawing far smaller', async () => {
    const bitmap = await createImageBitmap(
      new Blob([plainBytes(await fetchFixture(FIXTURES.huge))]),
    );
    const small = drawUpright(bitmap, 1, { width: 600, height: 400 });
    expect(drawUpright(bitmap, 1, { width: 5000, height: 5000 })).toMatchObject({
      ok: false,
      error: { code: 'CANVAS_LIMIT' },
    });
    bitmap.close();
    if (!small.ok) throw new Error(small.error.code);
    expect(isDark(pixelAt(small.value, 30, 20))).toBe(true);
    expect(isLight(pixelAt(small.value, 300, 200))).toBe(true);
  });
});

describe('refusing files that cannot be opened', () => {
  it('names the problem for empty, oversized, unknown and damaged files', async () => {
    expect(await decodeImage(await fetchFixture(FIXTURES.empty))).toMatchObject({
      ok: false,
      error: { code: 'FILE_EMPTY' },
    });
    expect(await decodeImage(await fetchFixture(FIXTURES.photo), { maxBytes: 1000 })).toMatchObject(
      {
        ok: false,
        error: { code: 'FILE_TOO_LARGE' },
      },
    );
    for (const name of [FIXTURES.random, FIXTURES.pdfSingle]) {
      expect(await decodeImage(await fetchFixture(name))).toMatchObject({
        ok: false,
        error: { code: 'FILE_TYPE_UNSUPPORTED' },
      });
    }
    expect(await decodeImage(await fetchFixture(FIXTURES.truncated))).toMatchObject({
      ok: false,
      error: { code: 'FILE_CORRUPT' },
    });
  });

  it('reports a readable header without image data as damaged', async () => {
    // Firefox and WebKit show garbled image data as a blank picture, but no browser opens a
    // file that has no image data at all.
    const tiny = await fetchFixture(FIXTURES.tinyPng);
    const headerOnly = concatBytes([tiny.subarray(0, 33), pngChunk('IEND', new Uint8Array(0))]);
    expect(await decodeImage(headerOnly)).toMatchObject({
      ok: false,
      error: { code: 'FILE_CORRUPT' },
    });
  });

  it('asks for JPG when the browser cannot open a HEIC photo', async () => {
    expect(await decodeImage(await fetchFixture(FIXTURES.heic))).toMatchObject({
      ok: false,
      error: { code: 'HEIC_UNSUPPORTED' },
    });
  });
});
