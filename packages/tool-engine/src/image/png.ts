/**
 * PNG chunks (ISO/IEC 15948, PNG 3rd edition). Chunks are parsed and rewritten; image data is
 * copied untouched.
 */
import { ascii, asciiBytes, concatBytes, crc32, dataView, hasPrefix, u32be } from '../core/bytes';
import type { Density } from './jpeg';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const METERS_PER_INCH = 0.0254;
/** Text, Exif and modification-time chunks: metadata that never affects the pixels. */
const METADATA_CHUNKS: ReadonlySet<string> = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);

export interface PngChunk {
  readonly type: string;
  readonly data: Uint8Array;
}

export interface PngLayout {
  /** Chunks up to and including IEND. */
  readonly chunks: readonly PngChunk[];
  /** False when the file ends before IEND (a truncated download, for example). */
  readonly complete: boolean;
  /** Bytes after IEND. */
  readonly trailing: number;
}

export function parsePng(bytes: Uint8Array): PngLayout | null {
  if (!hasPrefix(bytes, SIGNATURE)) return null;
  const view = dataView(bytes);
  const chunks: PngChunk[] = [];
  let offset: number = SIGNATURE.length;
  let complete = false;
  while (!complete && offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = ascii(bytes, offset + 4, 4);
    const end = offset + 12 + length;
    if (end > bytes.length) break;
    chunks.push({ type, data: bytes.subarray(offset + 8, offset + 8 + length) });
    offset = end;
    complete = type === 'IEND';
  }
  if (chunks[0]?.type !== 'IHDR') return null;
  return { chunks, complete, trailing: complete ? bytes.length - offset : 0 };
}

export interface PngInfo {
  readonly width: number;
  readonly height: number;
  readonly bitDepth: number;
  /** 0 grey, 2 RGB, 3 palette, 4 grey + alpha, 6 RGBA. */
  readonly colorType: number;
  readonly interlaced: boolean;
  readonly hasAlpha: boolean;
  readonly animated: boolean;
  readonly density: Density | null;
  readonly hasMetadata: boolean;
}

export function readPngInfo(bytes: Uint8Array): PngInfo | null {
  const layout = parsePng(bytes);
  const header = layout?.chunks[0];
  if (layout === null || header?.type !== 'IHDR' || header.data.length < 13) return null;
  const view = dataView(header.data);
  const width = view.getUint32(0);
  const height = view.getUint32(4);
  if (width === 0 || height === 0) return null;
  const colorType = view.getUint8(9);
  const types = new Set(layout.chunks.map((chunk) => chunk.type));
  const physical = layout.chunks.find((chunk) => chunk.type === 'pHYs');
  return {
    width,
    height,
    bitDepth: view.getUint8(8),
    colorType,
    interlaced: view.getUint8(12) === 1,
    hasAlpha: colorType === 4 || colorType === 6 || types.has('tRNS'),
    animated: types.has('acTL'),
    density: physical === undefined ? null : readDensity(physical.data),
    hasMetadata: [...types].some((type) => METADATA_CHUNKS.has(type)) || layout.trailing > 0,
  };
}

function readDensity(data: Uint8Array): Density | null {
  if (data.length < 9) return null;
  const view = dataView(data);
  // Unit 1 is the metre; unit 0 only states the pixel aspect ratio.
  if (view.getUint8(8) !== 1) return null;
  const x = view.getUint32(0);
  const y = view.getUint32(4);
  if (x === 0 || y === 0) return null;
  return { x: Math.round(x * METERS_PER_INCH), y: Math.round(y * METERS_PER_INCH) };
}

function chunkBytes(chunk: PngChunk): Uint8Array {
  const typeAndData = concatBytes([asciiBytes(chunk.type), chunk.data]);
  return concatBytes([u32be(chunk.data.length), typeAndData, u32be(crc32(typeAndData))]);
}

function rebuild(chunks: readonly PngChunk[]): Uint8Array {
  return concatBytes([Uint8Array.from(SIGNATURE), ...chunks.map(chunkBytes)]);
}

/** Removes text, Exif and time chunks and anything after IEND. */
export function stripPngMetadata(bytes: Uint8Array): Uint8Array | null {
  const layout = parsePng(bytes);
  if (!layout?.complete) return null;
  return rebuild(layout.chunks.filter((chunk) => !METADATA_CHUNKS.has(chunk.type)));
}

/** Pixels per metre for `dpi`; reading it back with readPngInfo gives `dpi` again. */
export function pixelsPerMeter(dpi: number): number {
  return Math.round(dpi / METERS_PER_INCH);
}

/** Sets the pHYs density to `dpi` dots per inch (stored in pixels per metre). */
export function setPngDensity(bytes: Uint8Array, dpi: number): Uint8Array | null {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 100_000) return null;
  const layout = parsePng(bytes);
  if (!layout?.complete) return null;
  const data = new Uint8Array(9);
  const view = dataView(data);
  view.setUint32(0, pixelsPerMeter(dpi));
  view.setUint32(4, pixelsPerMeter(dpi));
  view.setUint8(8, 1);
  const [header, ...rest] = layout.chunks.filter((chunk) => chunk.type !== 'pHYs');
  // pHYs must come before the image data; directly after IHDR is always valid.
  return header === undefined ? null : rebuild([header, { type: 'pHYs', data }, ...rest]);
}
