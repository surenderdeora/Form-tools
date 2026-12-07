/**
 * Encoding to the output formats (AGENTS.md §7). Canvas encoders produce JPEG, WebP and lossless
 * PNG; UPNG.js produces palette PNGs with fewer colours. Every file is finished the same way:
 * metadata a browser may have written is removed and the density (DPI) is written into the file.
 */
import type { AppError } from '@formtools/shared/errors';
import { mapResult, type Result } from '@formtools/shared/result';
import type { ImageOutputFormat } from '@formtools/shared/tools';
import UPNG from 'upng-js';
import { ownBuffer } from '../core/bytes';
import { detectFileKind } from '../core/detect';
import {
  createCanvas,
  encodeCanvas,
  releaseCanvas,
  type EncodableType,
  type EngineCanvas,
} from './canvas';
import { setJpegDensity, stripJpegMetadata } from './jpeg';
import { setPngDensity, stripPngMetadata } from './png';

export const OUTPUT_MIME: Readonly<Record<ImageOutputFormat, EncodableType>> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * Removes metadata and writes the density. WebP files from a canvas carry no metadata, and WebP
 * has no standard density field, so they are returned unchanged. Returns null when the bytes are
 * not a well-formed file of `format` (a browser without a WebP encoder returns PNG, for example).
 */
export function finishImage(
  bytes: Uint8Array,
  format: ImageOutputFormat,
  dpi: number | null,
): Uint8Array | null {
  switch (format) {
    case 'jpeg': {
      const stripped = stripJpegMetadata(bytes);
      return stripped === null || dpi === null ? stripped : setJpegDensity(stripped, dpi);
    }
    case 'png': {
      const stripped = stripPngMetadata(bytes);
      return stripped === null || dpi === null ? stripped : setPngDensity(stripped, dpi);
    }
    case 'webp':
      return detectFileKind(bytes) === 'webp' ? bytes : null;
  }
}

/** Pixels as UPNG.js wants them: one RGBA frame in its own buffer. */
export interface Pixels {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

/**
 * PNG with at most `colors` colours (2–256), chosen by UPNG.js's quantizer, or lossless when
 * `colors` is 0. Pure JavaScript: runs the same in a worker, on the main thread and in Node.
 */
export function encodePngWithUpng(pixels: Pixels, colors: number): Uint8Array {
  const frame = ownBuffer(
    new Uint8Array(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength),
  );
  return new Uint8Array(UPNG.encode([frame], pixels.width, pixels.height, colors));
}

let webpEncoding: Promise<boolean> | null = null;

/**
 * Whether this browser's canvas can encode WebP (Safari's could not for a long time and returns
 * PNG instead), found once per thread (AGENTS.md §7: feature-detect, then fall back to JPEG).
 */
export function canEncodeWebp(): Promise<boolean> {
  webpEncoding ??= detectWebp();
  return webpEncoding;
}

async function detectWebp(): Promise<boolean> {
  const pair = createCanvas({ width: 1, height: 1 });
  if (!pair.ok) return false;
  try {
    const encoded = await encodeCanvas(pair.value.canvas, 'image/webp', 0.8);
    return encoded.ok && encoded.value.type === 'image/webp';
  } finally {
    releaseCanvas(pair.value.canvas);
  }
}

/**
 * Encodes a canvas to JPEG or WebP at `quality` (0–1). A browser without a WebP encoder returns
 * PNG, so callers check canEncodeWebp() first.
 */
export async function encodeLossy(
  canvas: EngineCanvas,
  format: 'jpeg' | 'webp',
  quality: number,
): Promise<Result<Uint8Array, AppError>> {
  return mapResult(
    await encodeCanvas(canvas, OUTPUT_MIME[format], quality),
    (encoded) => encoded.bytes,
  );
}

/** Lossless PNG from the browser's own encoder (fast, native). */
export async function encodePngLossless(
  canvas: EngineCanvas,
): Promise<Result<Uint8Array, AppError>> {
  return mapResult(await encodeCanvas(canvas, 'image/png'), (encoded) => encoded.bytes);
}
