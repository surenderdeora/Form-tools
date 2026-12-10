/** Fixture access and pixel checks for the browser test suites. */
import type { CanvasPair } from '../image/canvas';
import { decodeImage, type DecodedImage, type DecodeOptions } from '../image/decode';
import { fixtureUrl, QUADRANTS, type Rgb } from './fixtures';

export async function fetchFixture(name: string): Promise<Uint8Array> {
  const response = await fetch(fixtureUrl(name));
  if (!response.ok) throw new Error(`fixture ${name}: HTTP ${String(response.status)}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Decodes bytes that must decode; a failure is a test failure with its error code. */
export async function decodeOrThrow(
  bytes: Uint8Array,
  options?: DecodeOptions,
): Promise<DecodedImage> {
  const result = await decodeImage(bytes, options);
  if (!result.ok) throw new Error(`decode failed: ${result.error.code}`);
  return result.value;
}

export type Rgba = readonly [number, number, number, number];

export function pixelAt(pair: CanvasPair, x: number, y: number): Rgba {
  const { data } = pair.context.getImageData(x, y, 1, 1);
  return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, data[3] ?? 0];
}

export function sizeOf(pair: CanvasPair): { width: number; height: number } {
  return { width: pair.canvas.width, height: pair.canvas.height };
}

export type Quadrant = keyof typeof QUADRANTS;

const QUADRANT_NAMES = Object.keys(QUADRANTS) as Quadrant[];

/** The quadrant colour nearest to `color`, which tolerates the colour shifts of lossy formats. */
export function nearestQuadrant(color: Rgb | Rgba): Quadrant {
  const distance = (name: Quadrant): number =>
    QUADRANTS[name].reduce((sum, channel, index) => sum + (channel - (color[index] ?? 0)) ** 2, 0);
  return QUADRANT_NAMES.reduce((best, name) => (distance(name) < distance(best) ? name : best));
}

/** What each quadrant of the picture shows, sampled at its centre. */
export function quadrantsOf(pair: CanvasPair): Record<Quadrant, Quadrant> {
  const { width, height } = pair.canvas;
  const at = (fx: number, fy: number): Quadrant =>
    nearestQuadrant(pixelAt(pair, Math.floor(width * fx), Math.floor(height * fy)));
  return {
    topLeft: at(0.25, 0.25),
    topRight: at(0.75, 0.25),
    bottomLeft: at(0.25, 0.75),
    bottomRight: at(0.75, 0.75),
  };
}

/** quadrantsOf() for the pattern shown the right way up. */
export const UPRIGHT: Readonly<Record<Quadrant, Quadrant>> = {
  topLeft: 'topLeft',
  topRight: 'topRight',
  bottomLeft: 'bottomLeft',
  bottomRight: 'bottomRight',
};

/** Whether this browser's <img> can display the bytes: the independent check for optional formats. */
export async function imageElementDecodes(bytes: Uint8Array, type: string): Promise<boolean> {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  const element = new Image();
  element.src = url;
  try {
    await element.decode();
    return element.naturalWidth > 0;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

function grayAt(data: Uint8ClampedArray, at: number): number {
  return 0.299 * (data[at] ?? 0) + 0.587 * (data[at + 1] ?? 0) + 0.114 * (data[at + 2] ?? 0);
}

/**
 * Bounds of the pixels darker than mid grey inside `area` (inclusive, the whole picture by
 * default), measured independently of the engine's own ink detection.
 */
export function darkBounds(pair: CanvasPair, area?: Box): Box | null {
  const { width, height } = pair.canvas;
  const { data } = pair.context.getImageData(0, 0, width, height);
  const within = area ?? { left: 0, top: 0, right: width - 1, bottom: height - 1 };
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = within.top; y <= within.bottom; y += 1) {
    for (let x = within.left; x <= within.right; x += 1) {
      if (grayAt(data, (y * width + x) * 4) >= 128) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? null : { left, top, right, bottom };
}

/** Runs of rows inside `area` that hold dark pixels: one run per line of text. */
export function darkRowRuns(pair: CanvasPair, area: Box): { top: number; bottom: number }[] {
  const { width, height } = pair.canvas;
  const { data } = pair.context.getImageData(0, 0, width, height);
  const runs: { top: number; bottom: number }[] = [];
  for (let y = area.top; y <= area.bottom; y += 1) {
    let dark = false;
    for (let x = area.left; x <= area.right && !dark; x += 1) {
      dark = grayAt(data, (y * width + x) * 4) < 128;
    }
    const last = runs.at(-1);
    if (dark && last?.bottom === y - 1) last.bottom = y;
    else if (dark) runs.push({ top: y, bottom: y });
  }
  return runs;
}
