/**
 * Canvas helpers for workers (OffscreenCanvas) and the main thread (HTMLCanvasElement where
 * OffscreenCanvas is missing, such as Safari before 16.4).
 */
import { CANVAS_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { Size } from './orientation';

export type EngineCanvas = OffscreenCanvas | HTMLCanvasElement;
export type EngineContext = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export interface CanvasPair {
  readonly canvas: EngineCanvas;
  readonly context: EngineContext;
}

export type EncodableType = 'image/jpeg' | 'image/png' | 'image/webp';

/** Whether a canvas of this size stays within the limits every supported browser can allocate. */
export function canvasFits(size: Size): boolean {
  return (
    Number.isInteger(size.width) &&
    Number.isInteger(size.height) &&
    size.width >= 1 &&
    size.height >= 1 &&
    size.width * size.height <= CANVAS_LIMITS.maxPixels
  );
}

export function hasOffscreenCanvas(): boolean {
  return typeof OffscreenCanvas === 'function';
}

function isOffscreen(canvas: EngineCanvas): canvas is OffscreenCanvas {
  return hasOffscreenCanvas() && canvas instanceof OffscreenCanvas;
}

export interface CanvasOptions {
  /** Pixels will be read back (getImageData): keeps the canvas in memory the CPU can reach. */
  readonly readback?: boolean;
}

/** A blank canvas, or CANVAS_LIMIT when the device cannot allocate it. */
export function createCanvas(
  size: Size,
  options: CanvasOptions = {},
): Result<CanvasPair, AppError> {
  if (!canvasFits(size)) return err(new AppError('CANVAS_LIMIT'));
  const settings: CanvasRenderingContext2DSettings = {
    willReadFrequently: options.readback === true,
  };
  if (hasOffscreenCanvas()) {
    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext('2d', settings);
    return context === null ? err(new AppError('CANVAS_LIMIT')) : ok({ canvas, context });
  }
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d', settings);
  return context === null ? err(new AppError('CANVAS_LIMIT')) : ok({ canvas, context });
}

/** High-quality resampling for every drawImage on this context. */
export function smooth(context: EngineContext): void {
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
}

export function fillWhite(context: EngineContext, size: Size): void {
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size.width, size.height);
  context.restore();
}

/**
 * Puts white paper behind the picture, so transparent areas encode as white in formats without
 * transparency (JPEG would make them black).
 */
export function paperBehind(pair: CanvasPair): void {
  const { canvas, context } = pair;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

/** Frees the canvas memory now instead of at garbage collection (matters on iOS). */
export function releaseCanvas(canvas: EngineCanvas): void {
  canvas.width = 0;
  canvas.height = 0;
}

export interface EncodedCanvas {
  readonly bytes: Uint8Array;
  /** The type the browser actually produced: browsers that cannot encode WebP return PNG. */
  readonly type: string;
}

/** Encodes the canvas, or CANVAS_LIMIT when the browser cannot (out of memory, or an empty canvas). */
export async function encodeCanvas(
  canvas: EngineCanvas,
  type: EncodableType,
  quality?: number,
): Promise<Result<EncodedCanvas, AppError>> {
  const blob = await canvasBlob(canvas, type, quality);
  if (blob === null) return err(new AppError('CANVAS_LIMIT'));
  return ok({ bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type });
}

/**
 * The encoded canvas as a Blob, or null when the browser cannot encode it. A Blob can be kept
 * outside the JavaScript heap, which matters when many pages are held at once.
 */
export async function canvasBlob(
  canvas: EngineCanvas,
  type: EncodableType,
  quality?: number,
): Promise<Blob | null> {
  if (isOffscreen(canvas)) {
    try {
      return await canvas.convertToBlob(quality === undefined ? { type } : { type, quality });
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

/** RGBA pixels of the whole canvas. */
export function readPixels(pair: CanvasPair): ImageData {
  return pair.context.getImageData(0, 0, pair.canvas.width, pair.canvas.height);
}

/** Bytes as a view over a plain ArrayBuffer, which Blob and transfer lists require. */
export function plainBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const { buffer } = bytes;
  return buffer instanceof ArrayBuffer
    ? new Uint8Array(buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes);
}
