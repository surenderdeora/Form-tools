/**
 * Dimensions and basic facts from the headers of the other input formats (WebP, GIF, BMP,
 * HEIC/AVIF), read without decoding. Returns null when a header is malformed.
 */
import { ascii, dataView } from '../core/bytes';
import type { Density } from './jpeg';

export interface HeaderInfo {
  readonly width: number;
  readonly height: number;
  /** null when the header does not say. */
  readonly hasAlpha: boolean | null;
  readonly animated: boolean;
  readonly density: Density | null;
}

function guarded(read: () => HeaderInfo | null): HeaderInfo | null {
  try {
    const info = read();
    return info !== null && info.width > 0 && info.height > 0 ? info : null;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** WebP container (RFC 9649): simple lossy (VP8), lossless (VP8L) or extended (VP8X). */
export function readWebpInfo(bytes: Uint8Array): HeaderInfo | null {
  return guarded(() => {
    const view = dataView(bytes);
    const chunk = ascii(bytes, 12, 4);
    if (chunk === 'VP8X') {
      const flags = view.getUint8(20);
      return {
        width: uint24le(view, 24) + 1,
        height: uint24le(view, 27) + 1,
        hasAlpha: (flags & 0x10) !== 0,
        animated: (flags & 0x02) !== 0,
        density: null,
      };
    }
    if (chunk === 'VP8L') {
      if (view.getUint8(20) !== 0x2f) return null;
      const bits = view.getUint32(21, true);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
        hasAlpha: ((bits >>> 28) & 1) === 1,
        animated: false,
        density: null,
      };
    }
    if (chunk === 'VP8 ') {
      // Key frame start code 9d 01 2a, then 14-bit width and height.
      if (view.getUint8(23) !== 0x9d || view.getUint8(24) !== 0x01 || view.getUint8(25) !== 0x2a) {
        return null;
      }
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
        hasAlpha: false,
        animated: false,
        density: null,
      };
    }
    return null;
  });
}

function uint24le(view: DataView, offset: number): number {
  return (
    view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16)
  );
}

/** GIF logical screen size; browsers decode the first frame. */
export function readGifInfo(bytes: Uint8Array): HeaderInfo | null {
  return guarded(() => {
    const view = dataView(bytes);
    return {
      width: view.getUint16(6, true),
      height: view.getUint16(8, true),
      hasAlpha: null,
      animated: false,
      density: null,
    };
  });
}

/** Windows bitmap: BITMAPCOREHEADER (12 bytes) or BITMAPINFOHEADER and later (40+ bytes). */
export function readBmpInfo(bytes: Uint8Array): HeaderInfo | null {
  return guarded(() => {
    const view = dataView(bytes);
    const headerSize = view.getUint32(14, true);
    if (headerSize === 12) {
      return {
        width: view.getUint16(18, true),
        height: view.getUint16(20, true),
        hasAlpha: false,
        animated: false,
        density: null,
      };
    }
    if (headerSize < 40) return null;
    const bitsPerPixel = view.getUint16(28, true);
    const ppmX = view.getInt32(38, true);
    const ppmY = view.getInt32(42, true);
    return {
      width: Math.abs(view.getInt32(18, true)),
      // Negative heights mean the rows are stored top-down.
      height: Math.abs(view.getInt32(22, true)),
      hasAlpha: bitsPerPixel === 32,
      animated: false,
      density:
        ppmX > 0 && ppmY > 0
          ? { x: Math.round(ppmX * 0.0254), y: Math.round(ppmY * 0.0254) }
          : null,
    };
  });
}

const CONTAINERS: ReadonlySet<string> = new Set(['meta', 'iprp', 'ipco']);

/**
 * HEIC/AVIF (ISO/IEC 23008-12): the largest `ispe` (image spatial extent) property, which belongs
 * to the primary image rather than its thumbnail or tiles, turned by `irot` when it is a quarter
 * or three-quarter turn.
 */
export function readHeifInfo(bytes: Uint8Array): HeaderInfo | null {
  return guarded(() => {
    const view = dataView(bytes);
    const extents: { width: number; height: number }[] = [];
    let quarterTurn = false;
    for (const { type, start, end } of boxes(bytes, 0, bytes.length)) {
      if (type === 'ispe' && end - start >= 12) {
        // Full box: version and flags, then width and height.
        extents.push({ width: view.getUint32(start + 4), height: view.getUint32(start + 8) });
      } else if (type === 'irot' && end > start) {
        quarterTurn = (view.getUint8(start) & 0x03) % 2 === 1;
      }
    }
    const largest = extents.reduce<{ width: number; height: number } | null>(
      (best, extent) =>
        best === null || extent.width * extent.height > best.width * best.height ? extent : best,
      null,
    );
    if (largest === null) return null;
    return {
      width: quarterTurn ? largest.height : largest.width,
      height: quarterTurn ? largest.width : largest.height,
      hasAlpha: null,
      animated: false,
      density: null,
    };
  });
}

interface Box {
  readonly type: string;
  /** Payload range. */
  readonly start: number;
  readonly end: number;
}

/** Each box between `from` and `to`, descending into the containers above. */
function* boxes(bytes: Uint8Array, from: number, to: number): Generator<Box> {
  const view = dataView(bytes);
  let offset = from;
  while (offset + 8 <= to) {
    let size = view.getUint32(offset);
    const type = ascii(bytes, offset + 4, 4);
    let header = 8;
    if (size === 1) {
      // 64-bit size; files this tool accepts are far below 4 GiB.
      size = Number(view.getBigUint64(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = to - offset;
    }
    const end = offset + size;
    if (size < header || end > to) return;
    if (CONTAINERS.has(type)) {
      // `meta` is a full box: four bytes of version and flags before its children.
      yield* boxes(bytes, offset + header + (type === 'meta' ? 4 : 0), end);
    } else {
      yield { type, start: offset + header, end };
    }
    offset = end;
  }
}
