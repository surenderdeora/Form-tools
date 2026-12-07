/** Pure size and rectangle arithmetic for the image pipeline. */
import { CANVAS_LIMITS, TARGET_SEARCH } from '@formtools/shared/constants';
import type { Size } from './orientation';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function area(size: Size): number {
  return size.width * size.height;
}

/** Scales a size by `factor`, rounding and never going below 1 px. */
export function scaleSize(size: Size, factor: number): Size {
  return {
    width: Math.max(1, Math.round(size.width * factor)),
    height: Math.max(1, Math.round(size.height * factor)),
  };
}

/**
 * The size an input is processed at: the longest side at most `workingMaxSide` and the area
 * within the canvas limit that iOS Safari enforces (AGENTS.md §7: "downscale huge inputs early").
 */
export function workingSize(size: Size): Size {
  const factor = Math.min(
    1,
    CANVAS_LIMITS.workingMaxSide / Math.max(size.width, size.height),
    Math.sqrt(CANVAS_LIMITS.maxPixels / area(size)),
  );
  if (factor >= 1) return size;
  return {
    width: Math.max(1, Math.floor(size.width * factor)),
    height: Math.max(1, Math.floor(size.height * factor)),
  };
}

/**
 * Intermediate sizes for a high-quality downscale: halve while that still stays at or above the
 * target, then the exact target. Browsers alias badly when one drawImage shrinks more than 2×.
 */
export function downscaleSteps(from: Size, to: Size): Size[] {
  const steps: Size[] = [];
  let current = from;
  while (current.width / 2 >= to.width && current.height / 2 >= to.height) {
    current = { width: Math.ceil(current.width / 2), height: Math.ceil(current.height / 2) };
    if (current.width === to.width && current.height === to.height) break;
    steps.push(current);
  }
  steps.push(to);
  return steps;
}

/** Output size for requested dimensions, keeping the aspect ratio when only one is given. */
export function resolveSize(source: Size, width: number | null, height: number | null): Size {
  if (width !== null && height !== null) return { width, height };
  if (width !== null) {
    return { width, height: Math.max(1, Math.round((width * source.height) / source.width)) };
  }
  if (height !== null) {
    return { width: Math.max(1, Math.round((height * source.width) / source.height)), height };
  }
  return source;
}

/**
 * How the source fills an output of a different shape:
 * - cover: the middle of the source is cropped to the output's shape (photos);
 * - contain: the whole source fits inside, centred, with the rest left white (signatures);
 * - fill: the source is stretched to the output.
 */
export type Fit = 'cover' | 'contain' | 'fill';

export interface Placement {
  /** Part of the source that is drawn. */
  readonly source: Rect;
  /** Where it lands in the output. */
  readonly target: Rect;
}

export function placement(source: Size, output: Size, fit: Fit): Placement {
  const full = { x: 0, y: 0, ...source };
  const whole = { x: 0, y: 0, ...output };
  if (fit === 'fill') return { source: full, target: whole };
  const sourceAspect = source.width / source.height;
  const outputAspect = output.width / output.height;
  if (fit === 'cover') {
    if (sourceAspect > outputAspect) {
      const width = source.height * outputAspect;
      return {
        source: { x: (source.width - width) / 2, y: 0, width, height: source.height },
        target: whole,
      };
    }
    const height = source.width / outputAspect;
    return {
      source: { x: 0, y: (source.height - height) / 2, width: source.width, height },
      target: whole,
    };
  }
  if (sourceAspect > outputAspect) {
    const height = Math.max(1, Math.round(output.width / sourceAspect));
    return {
      source: full,
      target: { x: 0, y: Math.floor((output.height - height) / 2), width: output.width, height },
    };
  }
  const width = Math.max(1, Math.round(output.height * sourceAspect));
  return {
    source: full,
    target: { x: Math.floor((output.width - width) / 2), y: 0, width, height: output.height },
  };
}

/**
 * Limits a crop that reaches outside the image (a zoomed-out passport crop, for example) to the
 * part that has pixels, and maps it into `target`. Returns null when the crop misses the image.
 */
export function clipCrop(crop: Rect, image: Size, target: Rect): Placement | null {
  const left = Math.max(crop.x, 0);
  const top = Math.max(crop.y, 0);
  const right = Math.min(crop.x + crop.width, image.width);
  const bottom = Math.min(crop.y + crop.height, image.height);
  if (right <= left || bottom <= top) return null;
  const scaleX = target.width / crop.width;
  const scaleY = target.height / crop.height;
  return {
    source: { x: left, y: top, width: right - left, height: bottom - top },
    target: {
      x: target.x + (left - crop.x) * scaleX,
      y: target.y + (top - crop.y) * scaleY,
      width: (right - left) * scaleX,
      height: (bottom - top) * scaleY,
    },
  };
}

/** True when a rectangle is a valid crop: finite, positive size, at least partly on the image. */
export function isUsableCrop(crop: Rect, image: Size): boolean {
  const values = [crop.x, crop.y, crop.width, crop.height];
  return (
    values.every(Number.isFinite) &&
    crop.width >= 1 &&
    crop.height >= 1 &&
    crop.x < image.width &&
    crop.y < image.height &&
    crop.x + crop.width > 0 &&
    crop.y + crop.height > 0
  );
}

/** Next size down in the target-size search (× scaleStep), or null at the minimum side. */
export function shrinkStep(size: Size): Size | null {
  const next = scaleSize(size, TARGET_SEARCH.scaleStep);
  if (Math.min(next.width, next.height) < TARGET_SEARCH.minSide) return null;
  if (next.width === size.width && next.height === size.height) return null;
  return next;
}

/** Next size up when a file must grow to a minimum size (÷ scaleStep), or null at the limit. */
export function growStep(size: Size): Size | null {
  // Rounded up so that even a 1 × 1 image grows.
  const next = {
    width: Math.ceil(size.width / TARGET_SEARCH.scaleStep),
    height: Math.ceil(size.height / TARGET_SEARCH.scaleStep),
  };
  if (area(next) > CANVAS_LIMITS.maxPixels) return null;
  if (Math.max(next.width, next.height) > CANVAS_LIMITS.workingMaxSide) return null;
  return next;
}
