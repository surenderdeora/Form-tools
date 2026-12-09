/**
 * The signature tool (AGENTS.md §5, §7): a photo or scan of a signature becomes dark ink on pure
 * white paper, trimmed to the ink with even padding, at the size and file size the portal asks
 * for. The cleaned picture goes through the same encoder and verdict as every image tool.
 */
import { SIGNATURE_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ImageOutputFormat } from '@formtools/shared/tools';
import type { ByteRange } from '@formtools/shared/units';
import { readPixels, releaseCanvas } from './canvas';
import type { DecodedImage } from './decode';
import { scaleSize, type Rect } from './geometry';
import {
  cleanInk,
  inkBounds,
  inkColor,
  inkShare,
  luminance,
  MAX_INK_SHARE,
  MIN_INK_CONTRAST,
  otsu,
  signatureLayout,
} from './ink';
import type { Size } from './orientation';
import { encodeImage, type ImageResult } from './pipeline';
import { isValidJob, workingRegion, type ImageJob } from './plan';
import { renderAt } from './render';

/**
 * Longest side the signature is analysed and cleaned at. Portals ask for signatures a few
 * hundred pixels wide, and a full 16.7-megapixel working image would need about 150 MB of pixel
 * buffers, too much for the low-end phones many visitors use.
 */
export const SIGNATURE_MAX_SIDE = 2048;

export interface SignatureJob {
  /** Part of the original to look at, in original pixels; null looks at all of it. */
  readonly crop: Rect | null;
  /**
   * Grey level (0 to SIGNATURE_LIMITS.maxThreshold) at or below which a pixel is ink; null
   * finds it automatically.
   */
  readonly threshold: number | null;
  /** Paper around the ink, in output pixels. */
  readonly paddingPx: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly format: ImageOutputFormat;
  readonly range: ByteRange | null;
  readonly quality: number;
  readonly dpi: number | null;
}

export interface SignatureResult extends ImageResult {
  /** The threshold used, so the slider can start from it. */
  readonly threshold: number;
  readonly automatic: boolean;
}

function isValidSignatureJob(job: SignatureJob): boolean {
  return (
    (job.threshold === null ||
      (Number.isInteger(job.threshold) &&
        job.threshold >= 0 &&
        job.threshold <= SIGNATURE_LIMITS.maxThreshold)) &&
    Number.isInteger(job.paddingPx) &&
    job.paddingPx >= 0 &&
    job.paddingPx <= SIGNATURE_LIMITS.maxPaddingPx
  );
}

/** The analysis size of a region: its working pixels, with the longest side capped. */
export function analysisSize(region: Rect): Size {
  const kept = {
    width: Math.max(1, Math.round(region.width)),
    height: Math.max(1, Math.round(region.height)),
  };
  const longest = Math.max(kept.width, kept.height);
  return longest <= SIGNATURE_MAX_SIDE ? kept : scaleSize(kept, SIGNATURE_MAX_SIDE / longest);
}

export async function processSignature(
  decoded: DecodedImage,
  job: SignatureJob,
): Promise<Result<SignatureResult, AppError>> {
  const imageJob: ImageJob = {
    crop: job.crop,
    width: job.width,
    height: job.height,
    fit: 'contain',
    format: job.format,
    range: job.range,
    quality: job.quality,
    lockDimensions: job.width !== null || job.height !== null,
    // Line art on white scales up cleanly, and portals ask for fixed pixel sizes.
    allowUpscale: true,
    dpi: job.dpi,
    background: 'white',
  };
  if (!isValidSignatureJob(job) || !isValidJob(imageJob, decoded.original)) {
    return err(new AppError('INPUT_INVALID'));
  }
  const working = { width: decoded.image.canvas.width, height: decoded.image.canvas.height };
  const region = workingRegion(decoded.original, working, job.crop);
  const size = analysisSize(region);
  const rendered = renderAt(decoded.image, { region, fit: 'fill', flatten: true }, size, {
    readback: true,
  });
  if (!rendered.ok) return rendered;
  const paper = rendered.value;
  try {
    const pixels = readPixels(paper);
    const gray = luminance(pixels.data);
    const automatic = job.threshold === null;
    const found = otsu(gray);
    const threshold = job.threshold ?? found.threshold;
    const bounds = inkBounds(gray, size, threshold);
    const plausible =
      bounds !== null &&
      inkShare(gray, threshold) <= MAX_INK_SHARE &&
      (!automatic || found.contrast >= MIN_INK_CONTRAST);
    if (!plausible) return err(new AppError('SIGNATURE_NOT_FOUND'));
    const layout = signatureLayout(bounds, job.width, job.height, job.paddingPx);
    if (layout === null) return err(new AppError('INPUT_INVALID'));
    const cleaned = cleanInk(gray, threshold, inkColor(pixels.data, gray, threshold));
    paper.context.putImageData(new ImageData(cleaned, size.width, size.height), 0, 0);
    const result = await encodeImage(
      paper,
      { region: layout.region, fit: 'contain', flatten: true },
      layout.size,
      { ...imageJob, width: layout.size.width, height: layout.size.height },
    );
    if (!result.ok) return result;
    // The ink in original pixels against the ink in output pixels; half a pixel is rounding.
    const crop = job.crop ?? { x: 0, y: 0, ...decoded.original };
    const upscaled =
      bounds.width * layout.scale > (bounds.width * crop.width) / size.width + 0.5 ||
      bounds.height * layout.scale > (bounds.height * crop.height) / size.height + 0.5;
    const notices = upscaled
      ? [...result.value.notices, 'upscaled' as const]
      : result.value.notices;
    return ok({ ...result.value, notices, threshold, automatic });
  } finally {
    releaseCanvas(paper.canvas);
  }
}
