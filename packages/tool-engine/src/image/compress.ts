/**
 * JPEG and WebP files within a byte range (AGENTS.md §7): the target search drives the canvas
 * encoder, and every file it measures is already finished (metadata removed, density written),
 * so the size it settles on is the size people download.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ByteRange } from '@formtools/shared/units';
import type { CanvasPair } from './canvas';
import { encodeLossy, finishImage } from './encode';
import { padJpegWithin } from './jpeg';
import type { Size } from './orientation';
import { RenderCache, type RenderPlan } from './render';
import { QUALITY_LEVELS, searchTarget, type TargetOutcome } from './target';

export interface LossyTarget {
  readonly format: 'jpeg' | 'webp';
  readonly range: ByteRange;
  readonly size: Size;
  readonly shrink: boolean;
  readonly grow: boolean;
  readonly dpi: number | null;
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
      // WebP has no standard place for filler bytes.
      pad: target.format === 'jpeg' ? padJpegWithin : null,
    });
  } finally {
    cache.release();
  }
}
