/**
 * Decoding in the browser (AGENTS.md §7). The bytes are checked and their header read first; the
 * browser decodes them with createImageBitmap; the result is turned upright (Exif orientation),
 * then as the person asked, and reduced to the working size on a canvas the rest of the pipeline
 * draws from.
 */
import { FILE_LIMIT_DEFAULTS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { IMAGE_KINDS, MIME_TYPES, type ImageKind } from '../core/detect';
import { checkImageInput, unsupportedType } from '../core/input';
import {
  createCanvas,
  encodeCanvas,
  fillWhite,
  plainBytes,
  releaseCanvas,
  smooth,
  type CanvasPair,
} from './canvas';
import { downscaleSteps, workingSize } from './geometry';
import { inspectImage, type ImageInfo } from './inspect';
import { setJpegOrientation } from './jpeg';
import {
  canvasMatrix,
  combineOrientations,
  orientedSize,
  type Orientation,
  type Size,
} from './orientation';

export interface DecodedImage {
  /** Upright and turned as asked, at most the working size; transparent where the image is. */
  readonly image: CanvasPair;
  readonly kind: ImageKind;
  /** Header facts; null for a HEIC/AVIF header this package cannot read but the browser can. */
  readonly info: ImageInfo | null;
  /** Size of the original file as displayed, turned as asked: crops are measured in it. */
  readonly original: Size;
}

export interface DecodeOptions {
  readonly maxBytes?: number;
  /**
   * Turns and mirroring someone chose (the crop tool), applied to the upright photo: Exif
   * orientation 6, for instance, turns it a quarter clockwise. None by default.
   */
  readonly turn?: Orientation | undefined;
}

/** Formats every supported browser opens, suggested when one cannot open the file it was given. */
const WIDELY_DECODED: readonly ImageKind[] = ['jpeg', 'png', 'webp'];

export async function decodeImage(
  bytes: Uint8Array,
  options: DecodeOptions = {},
): Promise<Result<DecodedImage, AppError>> {
  const checked = checkImageInput(
    bytes,
    options.maxBytes ?? FILE_LIMIT_DEFAULTS.imageMaxBytes,
    IMAGE_KINDS,
  );
  if (!checked.ok) return checked;
  const kind = checked.value;
  const inspected = inspectImage(bytes);
  if (!inspected.ok && kind !== 'heic' && kind !== 'avif') return inspected;
  const info = inspected.ok ? inspected.value : null;
  const orientation = info?.orientation ?? 1;
  const manual: Orientation =
    orientation !== 1 && !(await browserAppliesOrientation()) ? orientation : 1;
  const blob = new Blob([plainBytes(bytes)], { type: MIME_TYPES[kind] });
  const expected = info === null ? null : orientedSize(info, manual);
  const bitmap = await decodeBitmap(blob, expected);
  if (bitmap === null) return err(decodeFailure(kind));
  try {
    const turn = options.turn ?? 1;
    // One draw turns the photo upright and then as the person chose.
    const drawn = combineOrientations(manual, turn);
    const image = drawUpright(bitmap, drawn, workingSize(orientedSize(bitmap, drawn)));
    if (!image.ok) return image;
    const upright = info ?? orientedSize(bitmap, manual);
    return ok({ image: image.value, kind, info, original: orientedSize(upright, turn) });
  } finally {
    bitmap.close();
  }
}

/**
 * HEIC and AVIF files are often valid files the browser simply cannot open (HEIC outside Safari,
 * AVIF in older browsers); any other file that fails to decode is damaged.
 */
function decodeFailure(kind: ImageKind): AppError {
  if (kind === 'heic') return new AppError('HEIC_UNSUPPORTED');
  if (kind === 'avif') return unsupportedType(WIDELY_DECODED);
  return new AppError('FILE_CORRUPT');
}

/**
 * Decodes the blob. When the header says the image is larger than the working size, the browser
 * is asked to shrink while decoding, which needs far less memory; a browser that ignores the
 * request returns the full image, and one that resizes before orienting is caught by the size
 * check and decoded again normally.
 */
async function decodeBitmap(blob: Blob, expected: Size | null): Promise<ImageBitmap | null> {
  const reduced = expected === null ? null : workingSize(expected);
  if (expected !== null && reduced !== null && reduced !== expected) {
    const attempt = await tryDecode(blob, {
      resizeWidth: reduced.width,
      resizeHeight: reduced.height,
      resizeQuality: 'high',
    });
    if (attempt !== null) {
      const matches = (size: Size): boolean =>
        attempt.width === size.width && attempt.height === size.height;
      if (matches(reduced) || matches(expected)) return attempt;
      attempt.close();
    }
  }
  return tryDecode(blob);
}

async function tryDecode(blob: Blob, options?: ImageBitmapOptions): Promise<ImageBitmap | null> {
  try {
    return await (options === undefined
      ? createImageBitmap(blob)
      : createImageBitmap(blob, options));
  } catch {
    return null;
  }
}

/**
 * Draws `source` (stored orientation) upright at `target` (displayed orientation): halving steps
 * first for quality, then one transformed draw.
 */
export function drawUpright(
  source: CanvasImageSource & Size,
  orientation: Orientation,
  target: Size,
): Result<CanvasPair, AppError> {
  const steps = downscaleSteps(source, orientedSize(target, orientation));
  let current: CanvasImageSource & Size = source;
  let intermediate: CanvasPair | null = null;
  for (const step of steps.slice(0, -1)) {
    const next = createCanvas(step);
    if (!next.ok) {
      if (intermediate !== null) releaseCanvas(intermediate.canvas);
      return next;
    }
    smooth(next.value.context);
    next.value.context.drawImage(current, 0, 0, step.width, step.height);
    if (intermediate !== null) releaseCanvas(intermediate.canvas);
    intermediate = next.value;
    current = next.value.canvas;
  }
  const output = createCanvas(target);
  if (output.ok) {
    const { context } = output.value;
    smooth(context);
    context.setTransform(...canvasMatrix(orientation, current, target));
    context.drawImage(current, 0, 0);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (intermediate !== null) releaseCanvas(intermediate.canvas);
  return output;
}

let orientationProbe: Promise<boolean> | null = null;

/**
 * Whether this browser's createImageBitmap applies Exif orientation, found once per thread by
 * decoding a 2 × 1 JPEG tagged "turned 90°": an upright result is 1 × 2. Browsers differ here,
 * so the answer is measured rather than assumed.
 */
export function browserAppliesOrientation(): Promise<boolean> {
  orientationProbe ??= probeOrientation();
  return orientationProbe;
}

async function probeOrientation(): Promise<boolean> {
  const pair = createCanvas({ width: 2, height: 1 });
  if (!pair.ok) return false;
  fillWhite(pair.value.context, { width: 2, height: 1 });
  const encoded = await encodeCanvas(pair.value.canvas, 'image/jpeg', 0.9);
  releaseCanvas(pair.value.canvas);
  const tagged = encoded.ok ? setJpegOrientation(encoded.value.bytes, 6) : null;
  if (tagged === null) return false;
  const bitmap = await tryDecode(new Blob([plainBytes(tagged)], { type: 'image/jpeg' }));
  if (bitmap === null) return false;
  const applies = bitmap.width === 1 && bitmap.height === 2;
  bitmap.close();
  return applies;
}
