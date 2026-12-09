/**
 * The image pipeline (AGENTS.md §7): a decoded image and a job in, a finished file with its
 * machine-checked verdict out. Tools that change the pixels first (signature cleanup, the name
 * and date strip) hand their canvas to encodeImage.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ImageOutputFormat } from '@formtools/shared/tools';
import type { ByteRange } from '@formtools/shared/units';
import { targetUnreachable } from '../core/target';
import { releaseCanvas, type CanvasPair } from './canvas';
import { encodeLossyToTarget, encodePngToTarget } from './compress';
import type { DecodedImage } from './decode';
import { canEncodeWebp, encodeLossy, encodePngLossless, finishImage, OUTPUT_MIME } from './encode';
import type { Size } from './orientation';
import { outputFormat, planOutput, type ImageJob } from './plan';
import { renderAt, type RenderPlan } from './render';
import type { TargetOutcome } from './target';
import { checkImage, type ImageVerdict } from './verdict';

/** What the result card mentions besides the verdict. */
export type ImageNotice =
  /** The browser cannot encode WebP, so the file is a JPEG (WEBP_UNSUPPORTED message). */
  | 'webp-fallback'
  /** The search made the picture smaller than asked to meet the size limit. */
  | 'resized'
  /** The output has more pixels than the original part it shows. */
  | 'upscaled'
  /** The picture kept its size, but at most the working size: the original was larger. */
  | 'reduced'
  /** Filler bytes brought the file up to the minimum size. */
  | 'padded';

export interface ImageResult {
  readonly bytes: Uint8Array;
  readonly format: ImageOutputFormat;
  readonly mime: string;
  readonly size: Size;
  readonly verdict: ImageVerdict;
  readonly notices: readonly ImageNotice[];
}

export async function processImage(
  decoded: DecodedImage,
  job: ImageJob,
): Promise<Result<ImageResult, AppError>> {
  const working = { width: decoded.image.canvas.width, height: decoded.image.canvas.height };
  const planned = planOutput(decoded.original, working, job);
  if (!planned.ok) return planned;
  const result = await encodeImage(decoded.image, planned.value.render, planned.value.size, job);
  if (!result.ok) return result;
  const { notices } = result.value;
  const added: ImageNotice[] = [];
  if (planned.value.upscaled) added.push('upscaled');
  // A search that made the picture smaller has said so already.
  if (planned.value.reduced && !notices.includes('resized')) added.push('reduced');
  return added.length === 0 ? result : ok({ ...result.value, notices: [...notices, ...added] });
}

/** Encodes `image` drawn by `plan` at `size` as the job asks, then checks the file. */
export async function encodeImage(
  image: CanvasPair,
  plan: RenderPlan,
  size: Size,
  job: ImageJob,
): Promise<Result<ImageResult, AppError>> {
  const { format, fellBack } = outputFormat(job.format, await canEncodeWebp());
  const render = format === 'jpeg' ? { ...plan, flatten: true } : plan;
  const encoded =
    job.range === null
      ? await encodeOnce(image, render, size, format, job)
      : await encodeToRange(image, render, size, format, job, job.range);
  if (!encoded.ok) return encoded;
  const { bytes, padding } = encoded.value;
  const finalSize = encoded.value.size;
  const locked = job.range === null || job.lockDimensions;
  const verdict = checkImage(bytes, {
    formats: [format],
    range: job.range,
    width: locked ? size.width : null,
    height: locked ? size.height : null,
    dpi: job.dpi,
  });
  if (!verdict.ok) return verdict;
  const notices: ImageNotice[] = [];
  if (fellBack) notices.push('webp-fallback');
  if (finalSize.width !== size.width || finalSize.height !== size.height) notices.push('resized');
  if (padding > 0) notices.push('padded');
  return ok({
    bytes,
    format,
    mime: OUTPUT_MIME[format],
    size: finalSize,
    verdict: verdict.value,
    notices,
  });
}

interface Encoded {
  readonly bytes: Uint8Array;
  readonly size: Size;
  readonly padding: number;
}

async function encodeOnce(
  image: CanvasPair,
  plan: RenderPlan,
  size: Size,
  format: ImageOutputFormat,
  job: ImageJob,
): Promise<Result<Encoded, AppError>> {
  const rendered = renderAt(image, plan, size);
  if (!rendered.ok) return rendered;
  const canvas = rendered.value.canvas;
  const encoded =
    format === 'png'
      ? await encodePngLossless(canvas)
      : await encodeLossy(canvas, format, job.quality);
  releaseCanvas(canvas);
  if (!encoded.ok) return encoded;
  const finished = finishImage(encoded.value, format, job.dpi);
  return finished === null
    ? err(new AppError('PROCESSING_FAILED'))
    : ok({ bytes: finished, size, padding: 0 });
}

async function encodeToRange(
  image: CanvasPair,
  plan: RenderPlan,
  size: Size,
  format: ImageOutputFormat,
  job: ImageJob,
  range: ByteRange,
): Promise<Result<Encoded, AppError>> {
  const target = {
    range,
    size,
    shrink: !job.lockDimensions,
    grow: !job.lockDimensions && job.allowUpscale,
    dpi: job.dpi,
  };
  const outcome: Result<TargetOutcome<number>, AppError> = format === 'png'
    ? await encodePngToTarget(image, plan, target)
    : await encodeLossyToTarget(image, plan, { ...target, format });
  if (!outcome.ok) return outcome;
  const found = outcome.value;
  if (found.kind === 'found')
    return ok({ bytes: found.bytes, size: found.size, padding: found.padding });
  if (format === 'png') return err(new AppError('PNG_TARGET_UNREACHABLE'));
  return err(
    targetUnreachable('TARGET_SIZE_UNREACHABLE', range.maxBytes, found.smallest.bytes.length),
  );
}
