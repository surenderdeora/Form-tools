/**
 * Planning an image job (AGENTS.md §6–7): which part of the photo, at what size, on what
 * background. Pure arithmetic, so every rule is tested without a browser.
 */
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ImageOutputFormat } from '@formtools/shared/tools';
import { isValidByteRange, type ByteRange } from '@formtools/shared/units';
import { isValidDpi } from './dpi';
import { isUsableCrop, placement, resolveSize, type Fit, type Rect } from './geometry';
import type { Size } from './orientation';
import type { RenderPlan } from './render';

/** Largest output side a job may ask for (the largest a preset may state). */
export const MAX_OUTPUT_SIDE = IMAGE_OUTPUT_LIMITS.maxSide;

export interface ImageJob {
  /** Part of the displayed original to keep, in original pixels; null keeps everything. */
  readonly crop: Rect | null;
  /** Output size in pixels; a missing side follows the aspect ratio, both missing keep the size. */
  readonly width: number | null;
  readonly height: number | null;
  readonly fit: Fit;
  readonly format: ImageOutputFormat;
  /** Byte range to meet; null encodes once at `quality`. */
  readonly range: ByteRange | null;
  /** Encoder quality (0–1) when there is no range; PNG ignores it. */
  readonly quality: number;
  /** The size is fixed; otherwise the search may shrink it to meet the range. */
  readonly lockDimensions: boolean;
  /** The output may have more pixels than the original (small photos, minimum sizes). */
  readonly allowUpscale: boolean;
  readonly dpi: number | null;
  /** White behind transparent pixels; JPEG is always white because it cannot be transparent. */
  readonly background: 'white' | 'keep';
}

export interface OutputPlan {
  readonly render: RenderPlan;
  readonly size: Size;
  /** The output has more pixels than the part of the original it shows. */
  readonly upscaled: boolean;
  /**
   * The output keeps the picture's own size but has fewer pixels than the original part it
   * shows, because the original was larger than the working size.
   */
  readonly reduced: boolean;
}

function isSide(value: number | null): boolean {
  return value === null || (Number.isInteger(value) && value >= 1 && value <= MAX_OUTPUT_SIDE);
}

/** Every value of the job is in range and its crop touches the original. */
export function isValidJob(job: ImageJob, original: Size): boolean {
  return (
    isSide(job.width) &&
    isSide(job.height) &&
    Number.isFinite(job.quality) &&
    job.quality >= 0 &&
    job.quality <= 1 &&
    (job.dpi === null || isValidDpi(job.dpi)) &&
    (job.range === null || isValidByteRange(job.range)) &&
    (job.crop === null || isUsableCrop(job.crop, original))
  );
}

/** The crop (original pixels) on the working image; the whole working image without a crop. */
export function workingRegion(original: Size, working: Size, crop: Rect | null): Rect {
  const area = crop ?? { x: 0, y: 0, ...original };
  const scaleX = working.width / original.width;
  const scaleY = working.height / original.height;
  return {
    x: area.x * scaleX,
    y: area.y * scaleY,
    width: area.width * scaleX,
    height: area.height * scaleY,
  };
}

/**
 * Where the job's region lies in the working image (the decoded image, possibly reduced), the
 * output size and whether it enlarges. Upscaling is measured against the original pixels, which
 * are the real resolution of the photo.
 */
export function planOutput(
  original: Size,
  working: Size,
  job: ImageJob,
): Result<OutputPlan, AppError> {
  if (!isValidJob(job, original)) return err(new AppError('INPUT_INVALID'));
  const crop = job.crop ?? { x: 0, y: 0, ...original };
  const region = workingRegion(original, working, job.crop);
  const kept = {
    width: Math.max(1, Math.round(region.width)),
    height: Math.max(1, Math.round(region.height)),
  };
  const size = resolveSize(region, job.width, job.height);
  const output = size === region ? kept : size;
  const drawn = placement({ width: crop.width, height: crop.height }, output, job.fit);
  // Half a pixel of rounding is not enlarging.
  const upscaled =
    drawn.target.width > drawn.source.width + 0.5 ||
    drawn.target.height > drawn.source.height + 0.5;
  const reduced =
    output === kept &&
    (kept.width < Math.round(crop.width) || kept.height < Math.round(crop.height));
  if (upscaled && !job.allowUpscale) {
    return err(
      new AppError('IMAGE_TOO_SMALL', {
        width: Math.round(crop.width),
        height: Math.round(crop.height),
        minWidth: output.width,
        minHeight: output.height,
      }),
    );
  }
  return ok({
    render: { region, fit: job.fit, flatten: job.format === 'jpeg' || job.background === 'white' },
    size: output,
    upscaled,
    reduced,
  });
}

/** The format to write: WebP only where the browser can encode it, JPEG otherwise. */
export function outputFormat(
  requested: ImageOutputFormat,
  webpEncoding: boolean,
): { readonly format: ImageOutputFormat; readonly fellBack: boolean } {
  return requested === 'webp' && !webpEncoding
    ? { format: 'jpeg', fellBack: true }
    : { format: requested, fellBack: false };
}
