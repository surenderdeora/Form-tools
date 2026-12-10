/**
 * Files within a byte range (AGENTS.md §7): the target search drives the canvas encoder (JPEG,
 * WebP) or UPNG.js (PNG with fewer colours), and every file it measures is already finished
 * (metadata removed, density written), so the size it settles on is the size people download.
 */
import { TARGET_SEARCH } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ByteRange } from '@formtools/shared/units';
import { readPixels, type CanvasPair } from './canvas';
import { encodeLossy, encodePngWithUpng, finishImage } from './encode';
import { padJpegWithin } from './jpeg';
import type { Size } from './orientation';
import { RenderCache, type RenderPlan } from './render';
import { QUALITY_LEVELS, searchTarget, type TargetOutcome } from './target';

export interface TargetSettings {
  readonly range: ByteRange;
  readonly size: Size;
  readonly shrink: boolean;
  readonly grow: boolean;
  readonly dpi: number | null;
}

export interface LossyTarget extends TargetSettings {
  readonly format: 'jpeg' | 'webp';
}

export async function encodeLossyToTarget(
  image: CanvasPair,
  plan: RenderPlan,
  target: LossyTarget,
): Promise<Result<TargetOutcome<number>, AppError>> {
  const cache = new RenderCache(image, plan);
  const encode = async (size: Size, quality: number): Promise<Result<Uint8Array, AppError>> => {
    const canvas = cache.at(size);
    if (!canvas.ok) return canvas;
    const encoded = await encodeLossy(canvas.value.canvas, target.format, quality);
    if (!encoded.ok) return encoded;
    const finished = finishImage(encoded.value, target.format, target.dpi);
    return finished === null ? err(new AppError('PROCESSING_FAILED')) : ok(finished);
  };
  try {
    return await searchTarget({
      levels: QUALITY_LEVELS,
      encode,
      range: target.range,
      size: target.size,
      shrink: target.shrink,
      grow: target.grow,
      shrinkFloor: TARGET_SEARCH.shrinkFloorQuality,
      // WebP has no standard place for filler bytes.
      pad: target.format === 'jpeg' ? padJpegWithin : null,
    });
  } finally {
    cache.release();
  }
}

/**
 * UPNG.js colour counts from the smallest file to the largest; 0 keeps every colour (lossless).
 * Photos need JPEG to get small: a PNG with two colours is still large and looks like a poster.
 */
export const PNG_LEVELS: readonly [number, ...number[]] = [2, 4, 8, 16, 32, 64, 128, 256, 0];

export async function encodePngToTarget(
  image: CanvasPair,
  plan: RenderPlan,
  target: TargetSettings,
): Promise<Result<TargetOutcome<number>, AppError>> {
  const cache = new RenderCache(image, plan, { readback: true });
  // Pixels of the latest rendering: every colour count of one size quantizes the same pixels.
  let pixels: { readonly canvas: CanvasPair; readonly data: ImageData } | null = null;
  const encode = (size: Size, colours: number): Promise<Result<Uint8Array, AppError>> => {
    const canvas = cache.at(size);
    if (!canvas.ok) return Promise.resolve(canvas);
    if (pixels?.canvas !== canvas.value)
      pixels = { canvas: canvas.value, data: readPixels(canvas.value) };
    const { data } = pixels;
    const png = encodePngWithUpng(
      { data: data.data, width: data.width, height: data.height },
      colours,
    );
    const finished = finishImage(png, 'png', target.dpi);
    return Promise.resolve(
      finished === null ? err(new AppError('PROCESSING_FAILED')) : ok(finished),
    );
  };
  try {
    return await searchTarget({
      levels: PNG_LEVELS,
      encode,
      range: target.range,
      size: target.size,
      shrink: target.shrink,
      grow: target.grow,
      // Fewer colours lose nothing on signatures and scans, so every count stays available.
      shrinkFloor: null,
      pad: null,
    });
  } finally {
    cache.release();
  }
}
