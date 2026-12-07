/**
 * Signature cleanup on raw pixels (AGENTS.md §7): grayscale, an Otsu threshold (or the one people
 * set), white paper and dark ink, and the bounds of the ink for trimming. Pure, so it runs in a
 * worker, on the main thread and in Node tests alike.
 */
import type { Rect } from './geometry';
import type { Size } from './orientation';
import { MAX_OUTPUT_SIDE } from './plan';

export type Rgb = readonly [number, number, number];

/** Grey levels over which an edge fades from ink to paper, so strokes stay smooth. */
export const INK_SOFTNESS = 12;
/** Ink is darkened to at most this luminance, keeping its hue (blue stays blue). */
export const MAX_INK_LUMINANCE = 64;
/** Paper and ink must differ by this many grey levels for an automatic threshold. */
export const MIN_INK_CONTRAST = 40;
/** More ink than this share of the picture is a dark photo, not a signature on paper. */
export const MAX_INK_SHARE = 0.6;

function rec601(red: number, green: number, blue: number): number {
  return 0.299 * red + 0.587 * green + 0.114 * blue;
}

/** Rec. 601 luminance of each pixel, composited on white (transparent counts as paper). */
export function luminance(rgba: Uint8ClampedArray): Uint8Array {
  const gray = new Uint8Array(rgba.length / 4);
  for (let index = 0; index < gray.length; index += 1) {
    const at = index * 4;
    const alpha = (rgba[at + 3] ?? 255) / 255;
    const value = rec601(rgba[at] ?? 0, rgba[at + 1] ?? 0, rgba[at + 2] ?? 0);
    gray[index] = Math.round(value * alpha + 255 * (1 - alpha));
  }
  return gray;
}

export interface OtsuResult {
  /** Grey levels at or below this are ink. */
  readonly threshold: number;
  /** Mean paper grey minus mean ink grey; 0 when the picture has a single grey level. */
  readonly contrast: number;
}

/**
 * Otsu's method: the threshold that best separates two classes of grey levels. Every level in a
 * gap between the classes separates them equally well; the middle of the gap is used (as MATLAB's
 * graythresh does), so the soft edge of cleanInk falls between ink and paper instead of on the ink.
 */
export function otsu(gray: Uint8Array): OtsuResult {
  const histogram = new Float64Array(256);
  for (const value of gray) histogram[value] = (histogram[value] ?? 0) + 1;
  let total = 0;
  let sum = 0;
  for (let level = 0; level < 256; level += 1) {
    const count = histogram[level] ?? 0;
    total += count;
    sum += level * count;
  }
  let darkCount = 0;
  let darkSum = 0;
  let bestVariance = -1;
  let first = -1;
  let last = -1;
  let contrast = 0;
  for (let level = 0; level < 255; level += 1) {
    const count = histogram[level] ?? 0;
    darkCount += count;
    darkSum += level * count;
    const lightCount = total - darkCount;
    if (darkCount === 0 || lightCount === 0) continue;
    const darkMean = darkSum / darkCount;
    const lightMean = (sum - darkSum) / lightCount;
    // Between-class variance times total². Inside a gap the classes, and so the value, do not change.
    const variance = darkCount * lightCount * (lightMean - darkMean) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      first = level;
      last = level;
      contrast = lightMean - darkMean;
    } else if (variance === bestVariance && last === level - 1) {
      last = level;
    }
  }
  return first < 0
    ? { threshold: 127, contrast: 0 }
    : { threshold: Math.floor((first + last) / 2), contrast };
}

/** How much of a pixel is ink (0 paper … 1 ink), with a soft edge around the threshold. */
export function inkAmount(gray: number, threshold: number): number {
  return Math.min(1, Math.max(0, (threshold + INK_SOFTNESS - gray) / (2 * INK_SOFTNESS)));
}

/**
 * The colour to draw ink with: the average of the clearly dark pixels, darkened to at most
 * MAX_INK_LUMINANCE. Black when there are none.
 */
export function inkColor(rgba: Uint8ClampedArray, gray: Uint8Array, threshold: number): Rgb {
  let count = 0;
  let red = 0;
  let green = 0;
  let blue = 0;
  for (let index = 0; index < gray.length; index += 1) {
    if ((gray[index] ?? 255) > threshold - INK_SOFTNESS) continue;
    count += 1;
    red += rgba[index * 4] ?? 0;
    green += rgba[index * 4 + 1] ?? 0;
    blue += rgba[index * 4 + 2] ?? 0;
  }
  if (count === 0) return [0, 0, 0];
  red /= count;
  green /= count;
  blue /= count;
  const light = rec601(red, green, blue);
  const factor = light > MAX_INK_LUMINANCE ? MAX_INK_LUMINANCE / light : 1;
  return [Math.round(red * factor), Math.round(green * factor), Math.round(blue * factor)];
}

/** Pure white paper and solid ink of one colour, opaque. */
export function cleanInk(
  gray: Uint8Array,
  threshold: number,
  color: Rgb,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(gray.length * 4);
  for (let index = 0; index < gray.length; index += 1) {
    const amount = inkAmount(gray[index] ?? 255, threshold);
    const at = index * 4;
    out[at] = 255 - amount * (255 - color[0]);
    out[at + 1] = 255 - amount * (255 - color[1]);
    out[at + 2] = 255 - amount * (255 - color[2]);
    out[at + 3] = 255;
  }
  return out;
}

/**
 * Bounds of the ink, inclusive of the outermost ink pixels. A pixel counts only when at least
 * two of its eight neighbours are ink too, so dust and sensor specks do not stretch the trim.
 */
export function inkBounds(gray: Uint8Array, size: Size, threshold: number): Rect | null {
  const { width, height } = size;
  const isInk = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && (gray[y * width + x] ?? 255) <= threshold;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isInk(x, y)) continue;
      let neighbours = 0;
      for (let dy = -1; dy <= 1 && neighbours < 2; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if ((dx !== 0 || dy !== 0) && isInk(x + dx, y + dy)) neighbours += 1;
        }
      }
      if (neighbours < 2) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** Share of pixels at or below the threshold. */
export function inkShare(gray: Uint8Array, threshold: number): number {
  let ink = 0;
  for (const value of gray) if (value <= threshold) ink += 1;
  return gray.length === 0 ? 0 : ink / gray.length;
}

export interface SignatureLayout {
  /** Part of the cleaned picture to draw, padding included; it may reach past the edges. */
  readonly region: Rect;
  readonly size: Size;
  /** Output pixels per picture pixel. */
  readonly scale: number;
}

/**
 * Where the trimmed ink goes: centred in the output with at least `padding` output pixels of
 * paper on every side. Without a size the ink keeps its pixels and the output is the ink plus
 * the padding. With one side, the ink fills that side inside the padding and the other side
 * follows. With both, the ink is contained in the box inside the padding. Returns null when the
 * padding leaves no room for the ink or a computed side exceeds MAX_OUTPUT_SIDE.
 */
export function signatureLayout(
  bounds: Rect,
  width: number | null,
  height: number | null,
  padding: number,
): SignatureLayout | null {
  const across = width === null ? Infinity : (width - 2 * padding) / bounds.width;
  const down = height === null ? Infinity : (height - 2 * padding) / bounds.height;
  const fitted = Math.min(across, down);
  const scale = fitted === Infinity ? 1 : fitted;
  if (scale <= 0) return null;
  const size = {
    width: width ?? Math.max(1, Math.round(bounds.width * scale + 2 * padding)),
    height: height ?? Math.max(1, Math.round(bounds.height * scale + 2 * padding)),
  };
  if (Math.max(size.width, size.height) > MAX_OUTPUT_SIDE) return null;
  const margin = padding / scale;
  return {
    region: {
      x: bounds.x - margin,
      y: bounds.y - margin,
      width: bounds.width + 2 * margin,
      height: bounds.height + 2 * margin,
    },
    size,
    scale,
  };
}
