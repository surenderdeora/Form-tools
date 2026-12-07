import { describe, expect, it } from 'vitest';
import { decodeOrThrow, fetchFixture, pixelAt, type Rgba } from '../test-support/browser';
import { FIXTURES, SIGNATURE_INK, SIGNATURE_INK_BOUNDS } from '../test-support/fixtures';
import { createCanvas, type CanvasPair, type EngineContext } from './canvas';
import type { DecodedImage } from './decode';
import type { Size } from './orientation';
import {
  processSignature,
  SIGNATURE_MAX_SIDE,
  type SignatureJob,
  type SignatureResult,
} from './signature';

const JOB: SignatureJob = {
  crop: null,
  threshold: null,
  paddingPx: 10,
  width: null,
  height: null,
  format: 'png',
  range: null,
  quality: 0.92,
  dpi: null,
};

const INK_WIDTH = SIGNATURE_INK_BOUNDS.right - SIGNATURE_INK_BOUNDS.left + 1;
const INK_HEIGHT = SIGNATURE_INK_BOUNDS.bottom - SIGNATURE_INK_BOUNDS.top + 1;

async function sign(decoded: DecodedImage, job: Partial<SignatureJob>): Promise<SignatureResult> {
  const result = await processSignature(decoded, { ...JOB, ...job });
  if (!result.ok) throw new Error(`signature failed: ${result.error.code}`);
  return result.value;
}

async function fixture(): Promise<DecodedImage> {
  return decodeOrThrow(await fetchFixture(FIXTURES.signature));
}

/** A picture drawn on a canvas, handed over the way decodeImage hands over a decoded file. */
function drawn(size: Size, draw: (context: EngineContext) => void): DecodedImage {
  const pair = createCanvas(size);
  if (!pair.ok) throw new Error(pair.error.code);
  draw(pair.value.context);
  return { image: pair.value, kind: 'png', info: null, original: size };
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Bounds of the pixels darker than mid grey, measured independently of the engine's trim. */
function darkBounds(pair: CanvasPair): Box | null {
  const { width, height } = pair.canvas;
  const { data } = pair.context.getImageData(0, 0, width, height);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const gray =
        0.299 * (data[at] ?? 0) + 0.587 * (data[at + 1] ?? 0) + 0.114 * (data[at + 2] ?? 0);
      if (gray >= 128) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? null : { left, top, right, bottom };
}

/** Whether every pixel of the band `depth` pixels deep along each edge is pure white. */
function whiteBorder(pair: CanvasPair, depth: number): boolean {
  const { width, height } = pair.canvas;
  const { data } = pair.context.getImageData(0, 0, width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inBand = x < depth || y < depth || x >= width - depth || y >= height - depth;
      const at = (y * width + x) * 4;
      if (inBand && [0, 1, 2, 3].some((channel) => data[at + channel] !== 255)) return false;
    }
  }
  return true;
}

function near(pixel: Rgba, expected: Rgba, tolerance: number): boolean {
  return pixel.every((channel, index) => Math.abs(channel - (expected[index] ?? 0)) <= tolerance);
}

const WHITE: Rgba = [255, 255, 255, 255];
const DRAWN_INK: Rgba = [16, 16, 16, 255];

describe('the signature tool', () => {
  it('cleans a photographed signature: white paper, its own dark ink, trimmed with even padding', async () => {
    const result = await sign(await fixture(), {});
    expect(result).toMatchObject({ format: 'png', automatic: true, verdict: { ok: true } });
    expect(result.threshold).toBeGreaterThan(60);
    expect(result.threshold).toBeLessThan(200);
    // The ink plus 10 px of paper on each side; JPEG blur moves an edge by a pixel at most.
    expect(Math.abs(result.size.width - (INK_WIDTH + 20))).toBeLessThanOrEqual(2);
    expect(Math.abs(result.size.height - (INK_HEIGHT + 20))).toBeLessThanOrEqual(2);

    const back = (await decodeOrThrow(result.bytes)).image;
    expect(whiteBorder(back, 7)).toBe(true);
    const box = darkBounds(back);
    if (box === null) throw new Error('no ink in the output');
    const { width, height } = result.size;
    for (const margin of [box.left, box.top, width - 1 - box.right, height - 1 - box.bottom]) {
      expect(Math.abs(margin - 10)).toBeLessThanOrEqual(2);
    }
    // The middle of the 7 px bar under the loops (fixture x 300, y 170) keeps the blue ink.
    const stroke = pixelAt(
      back,
      box.left + 300 - SIGNATURE_INK_BOUNDS.left,
      box.top + 170 - SIGNATURE_INK_BOUNDS.top,
    );
    expect(near(stroke, [...SIGNATURE_INK, 255], 16)).toBe(true);
  });

  it('fits a portal size and byte range as a JPEG at the requested DPI', async () => {
    const result = await sign(await fixture(), {
      width: 140,
      height: 60,
      format: 'jpeg',
      range: { minBytes: 0, maxBytes: 10_000 },
      dpi: 200,
    });
    expect(result).toMatchObject({
      format: 'jpeg',
      size: { width: 140, height: 60 },
      verdict: { ok: true, info: { density: { x: 200, y: 200 } } },
    });
    expect(result.bytes.length).toBeLessThanOrEqual(10_000);
    expect(result.notices).not.toContain('upscaled');

    const box = darkBounds((await decodeOrThrow(result.bytes)).image);
    if (box === null) throw new Error('no ink in the output');
    // The ink fills the width inside the padding and sits in the middle vertically.
    expect(Math.abs(box.left - 10)).toBeLessThanOrEqual(2);
    expect(Math.abs(139 - box.right - 10)).toBeLessThanOrEqual(2);
    expect(box.top).toBeGreaterThanOrEqual(10);
    expect(Math.abs(box.top - (59 - box.bottom))).toBeLessThanOrEqual(2);
  });

  it('enlarges a signature to a requested width and says so', async () => {
    const result = await sign(await fixture(), { width: 1000, paddingPx: 0 });
    expect(result.size.width).toBe(1000);
    expect(
      Math.abs(result.size.height - Math.round((INK_HEIGHT * 1000) / INK_WIDTH)),
    ).toBeLessThanOrEqual(5);
    expect(result.notices).toContain('upscaled');
  });

  it('trims a drawn signature exactly, on white even where it was transparent', async () => {
    const decoded = drawn({ width: 200, height: 100 }, (context) => {
      context.fillStyle = '#101010';
      context.fillRect(40, 30, 120, 8);
      context.fillRect(60, 50, 20, 20);
    });
    const result = await sign(decoded, { paddingPx: 5 });
    // Ink from (40, 30) to (159, 69), plus 5 px of paper on each side.
    expect(result.size).toEqual({ width: 130, height: 50 });
    // Ink at 16 and paper at 255: the middle of the gap, so the ink stays solid.
    expect(result.threshold).toBe(135);
    expect(result.notices).toEqual([]);
    const back = (await decodeOrThrow(result.bytes)).image;
    const at = (x: number, y: number): Rgba => pixelAt(back, x, y);
    expect(near(at(4, 4), WHITE, 0)).toBe(true);
    expect(near(at(5, 5), DRAWN_INK, 1)).toBe(true);
    expect(near(at(124, 5), DRAWN_INK, 1)).toBe(true);
    expect(near(at(125, 5), WHITE, 0)).toBe(true);
    expect(near(at(25, 44), DRAWN_INK, 1)).toBe(true);
    expect(near(at(25, 45), WHITE, 0)).toBe(true);
    expect(near(at(100, 30), WHITE, 0)).toBe(true);
  });

  it('looks for the ink only inside the crop', async () => {
    const result = await sign(await fixture(), { crop: { x: 0, y: 0, width: 300, height: 240 } });
    // The ink now ends at the crop's right edge (x 299).
    expect(
      Math.abs(result.size.width - (300 - SIGNATURE_INK_BOUNDS.left + 20)),
    ).toBeLessThanOrEqual(2);
    expect(Math.abs(result.size.height - (INK_HEIGHT + 20))).toBeLessThanOrEqual(2);
  });

  it('uses the threshold people set, and finds nothing when no pixel is that dark', async () => {
    const decoded = await fixture();
    const result = await sign(decoded, { threshold: 100 });
    expect(result).toMatchObject({ automatic: false, threshold: 100, verdict: { ok: true } });
    expect(await processSignature(decoded, { ...JOB, threshold: 0 })).toMatchObject({
      ok: false,
      error: { code: 'SIGNATURE_NOT_FOUND' },
    });
  });

  it('finds no signature on blank paper or in a mostly dark picture', async () => {
    const size = { width: 300, height: 120 };
    const blank = drawn(size, (context) => {
      const image = context.createImageData(size.width, size.height);
      for (let index = 0; index < image.data.length; index += 4) {
        const noise = (index / 4) % 7;
        image.data.set([230 + noise, 228 + noise, 220 + noise, 255], index);
      }
      context.putImageData(image, 0, 0);
    });
    expect(await processSignature(blank, JOB)).toMatchObject({
      ok: false,
      error: { code: 'SIGNATURE_NOT_FOUND' },
    });
    const dark = drawn(size, (context) => {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size.width, size.height);
      context.fillStyle = '#202020';
      context.fillRect(0, 0, 220, size.height);
    });
    expect(await processSignature(dark, JOB)).toMatchObject({
      ok: false,
      error: { code: 'SIGNATURE_NOT_FOUND' },
    });
  });

  it('analyses a large picture at a capped size', async () => {
    const decoded = drawn({ width: 3000, height: 1000 }, (context) => {
      context.fillStyle = '#101010';
      context.fillRect(100, 400, 2800, 200);
    });
    const result = await sign(decoded, {});
    const scale = SIGNATURE_MAX_SIDE / 3000;
    expect(Math.abs(result.size.width - (Math.round(2800 * scale) + 20))).toBeLessThanOrEqual(3);
    expect(Math.abs(result.size.height - (Math.round(200 * scale) + 20))).toBeLessThanOrEqual(3);
    expect(result.notices).not.toContain('upscaled');
  });

  it('refuses invalid jobs', async () => {
    const decoded = await fixture();
    const invalid: Partial<SignatureJob>[] = [
      { paddingPx: -1 },
      { paddingPx: 201 },
      { paddingPx: 2.5 },
      { threshold: 255 },
      { threshold: -1 },
      { threshold: 3.5 },
      { width: 0 },
      // No room for the ink inside the padding.
      { width: 20, paddingPx: 10 },
    ];
    for (const job of invalid) {
      expect(await processSignature(decoded, { ...JOB, ...job })).toMatchObject({
        ok: false,
        error: { code: 'INPUT_INVALID' },
      });
    }
  });
});
