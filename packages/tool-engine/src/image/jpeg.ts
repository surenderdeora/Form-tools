/**
 * JPEG structure (ITU-T T.81, JFIF 1.02, Exif 2.32). Header segments are parsed and rewritten;
 * the compressed image data is copied byte for byte, so nothing here re-encodes pixels.
 */
import { ascii, asciiBytes, concatBytes, dataView, u16be } from '../core/bytes';
import { isOrientation, type Orientation } from './orientation';

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP14 = 0xee;
const APP15 = 0xef;
const COM = 0xfe;
/** Largest payload of one segment: the 16-bit length counts itself. */
const MAX_PAYLOAD = 0xffff - 2;

const START_OF_FRAME: ReadonlySet<number> = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);
const PROGRESSIVE_FRAMES: ReadonlySet<number> = new Set([0xc2, 0xc6, 0xca, 0xce]);
/** Baseline, extended and progressive DCT with Huffman coding (SOF0–SOF2). */
const HUFFMAN_DCT_FRAMES: ReadonlySet<number> = new Set([0xc0, 0xc1, 0xc2]);

export interface JpegSegment {
  /** Second byte of the marker, e.g. 0xe0 for APP0. */
  readonly marker: number;
  /** Bytes after the two-byte length field. */
  readonly payload: Uint8Array;
}

export interface JpegLayout {
  /** Segments between SOI and the first scan, in file order. */
  readonly segments: readonly JpegSegment[];
  /** Offset of the first SOS marker. */
  readonly scanStart: number;
  /** Offset just past EOI; anything after it (thumbnails, motion-photo video) is not image data. */
  readonly end: number;
}

/** Parses the header segments and finds the end of the image; null when the data is not a JPEG. */
export function parseJpeg(bytes: Uint8Array): JpegLayout | null {
  if (bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  const view = dataView(bytes);
  const segments: JpegSegment[] = [];
  let offset = 2;
  for (;;) {
    const marker = nextMarker(bytes, offset);
    if (marker === null) return null;
    if (marker.code === EOI || marker.code === SOI || marker.code === 0x00) return null;
    if (marker.offset + 4 > bytes.length) return null;
    const length = view.getUint16(marker.offset + 2);
    const end = marker.offset + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker.code === SOS) {
      return { segments, scanStart: marker.offset, end: findEnd(bytes, end) };
    }
    segments.push({ marker: marker.code, payload: bytes.subarray(marker.offset + 4, end) });
    offset = end;
  }
}

/**
 * The next marker at or after `offset`, skipping fill bytes and any stray bytes before it (which
 * decoders tolerate). Returns the offset of the 0xFF directly before the marker code.
 */
function nextMarker(bytes: Uint8Array, offset: number): { offset: number; code: number } | null {
  let index = offset;
  while (index + 1 < bytes.length) {
    if (bytes[index] === 0xff) {
      const code = bytes[index + 1];
      if (code !== 0xff && code !== undefined) return { offset: index, code };
    }
    index += 1;
  }
  return null;
}

/**
 * Walks the scans after the first one (progressive images have several, with table segments in
 * between) to the EOI marker. In compressed data every 0xFF is followed by 0x00 or a restart
 * marker, so any other marker ends the scan.
 */
function findEnd(bytes: Uint8Array, scanDataStart: number): number {
  const view = dataView(bytes);
  let index = scanDataStart;
  while (index + 1 < bytes.length) {
    if (bytes[index] !== 0xff) {
      index += 1;
      continue;
    }
    const code = view.getUint8(index + 1);
    if (code === 0x00 || (code >= 0xd0 && code <= 0xd7) || code === 0xff) {
      index += code === 0xff ? 1 : 2;
      continue;
    }
    if (code === EOI) return index + 2;
    if (index + 4 > bytes.length) break;
    // A table or a further scan header: skip its payload and keep scanning.
    index += 2 + view.getUint16(index + 2);
  }
  return bytes.length;
}

export interface Density {
  /** Dots per inch, horizontally and vertically. */
  readonly x: number;
  readonly y: number;
}

export interface JpegInfo {
  readonly width: number;
  readonly height: number;
  /** 1 = greyscale, 3 = colour (YCbCr or RGB), 4 = CMYK or YCCK. */
  readonly components: number;
  /** Bits per sample: 8 in nearly every file, 12 in some medical and scientific ones. */
  readonly precision: number;
  /**
   * Baseline, extended or progressive DCT with Huffman coding: what every browser and the PDF
   * DCTDecode filter read. Lossless, hierarchical and arithmetic-coded files are rare.
   */
  readonly huffmanDct: boolean;
  readonly progressive: boolean;
  readonly orientation: Orientation;
  /**
   * From Exif when it states one (Windows and libvips read it first), else from JFIF; null when
   * the file states none. Files this package writes carry only JFIF, so the two never disagree.
   */
  readonly density: Density | null;
  /**
   * Exif, XMP, IPTC, comments or other non-image data are present. An Exif header that holds
   * only the orientation (as this package writes to keep a photo upright) does not count.
   */
  readonly hasMetadata: boolean;
}

export function readJpegInfo(bytes: Uint8Array): JpegInfo | null {
  const layout = parseJpeg(bytes);
  if (layout === null) return null;
  let frame: Pick<
    JpegInfo,
    'width' | 'height' | 'components' | 'precision' | 'huffmanDct' | 'progressive'
  > | null = null;
  let jfifDensity: Density | null = null;
  let exif: ExifSummary | null = null;
  for (const segment of layout.segments) {
    const payload = dataView(segment.payload);
    if (START_OF_FRAME.has(segment.marker) && segment.payload.length >= 6) {
      frame = {
        precision: payload.getUint8(0),
        height: payload.getUint16(1),
        width: payload.getUint16(3),
        components: payload.getUint8(5),
        huffmanDct: HUFFMAN_DCT_FRAMES.has(segment.marker),
        progressive: PROGRESSIVE_FRAMES.has(segment.marker),
      };
    } else if (segment.marker === APP0 && isJfif(segment.payload)) {
      jfifDensity = readJfifDensity(segment.payload);
    } else if (segment.marker === APP1 && isExif(segment.payload)) {
      exif = readExif(segment.payload.subarray(6));
    }
  }
  if (frame === null || frame.width === 0 || frame.height === 0) return null;
  return {
    ...frame,
    orientation: exif?.orientation ?? 1,
    density: exif?.density ?? jfifDensity,
    hasMetadata:
      layout.segments.some((segment) => !isImageSegment(segment) && !isOrientationOnly(segment)) ||
      layout.end < bytes.length,
  };
}

function isOrientationOnly(segment: JpegSegment): boolean {
  return (
    segment.marker === APP1 &&
    isExif(segment.payload) &&
    readExif(segment.payload.subarray(6))?.orientationOnly === true
  );
}

function isJfif(payload: Uint8Array): boolean {
  return ascii(payload, 0, 5) === 'JFIF\0' && payload.length >= 12;
}

function isExif(payload: Uint8Array): boolean {
  return ascii(payload, 0, 6) === 'Exif\0\0';
}

function isIcc(payload: Uint8Array): boolean {
  return ascii(payload, 0, 12) === 'ICC_PROFILE\0';
}

function isAdobe(payload: Uint8Array): boolean {
  return ascii(payload, 0, 5) === 'Adobe';
}

/** Segments that affect how pixels decode: everything except metadata and comments. */
function isImageSegment(segment: JpegSegment): boolean {
  const { marker, payload } = segment;
  if (marker === APP0) return isJfif(payload);
  // Colour profile: removing it would change how colours display.
  if (marker === APP2) return isIcc(payload);
  // Colour transform of CMYK/YCCK images.
  if (marker === APP14) return isAdobe(payload);
  return marker !== COM && (marker < APP0 || marker > APP15);
}

function readJfifDensity(payload: Uint8Array): Density | null {
  const view = dataView(payload);
  const units = view.getUint8(7);
  const x = view.getUint16(8);
  const y = view.getUint16(10);
  if (x === 0 || y === 0) return null;
  if (units === 1) return { x, y };
  // Dots per centimetre.
  if (units === 2) return { x: Math.round(x * 2.54), y: Math.round(y * 2.54) };
  // Units 0 only gives the pixel aspect ratio.
  return null;
}

interface ExifSummary {
  readonly orientation: Orientation;
  readonly density: Density | null;
  /** The header holds the orientation tag and nothing else. */
  readonly orientationOnly: boolean;
}

const TAG_ORIENTATION = 0x0112;
const TAG_X_RESOLUTION = 0x011a;
const TAG_Y_RESOLUTION = 0x011b;
const TAG_RESOLUTION_UNIT = 0x0128;
const TYPE_SHORT = 3;
const TYPE_RATIONAL = 5;

/** Reads the first IFD of a TIFF structure (the Exif payload after "Exif\0\0"). */
function readExif(tiff: Uint8Array): ExifSummary | null {
  try {
    const view = dataView(tiff);
    const order = ascii(tiff, 0, 2);
    if (order !== 'II' && order !== 'MM') return null;
    const little = order === 'II';
    if (view.getUint16(2, little) !== 42) return null;
    const ifd = view.getUint32(4, little);
    const count = view.getUint16(ifd, little);
    let orientation: Orientation = 1;
    let xResolution: number | null = null;
    let yResolution: number | null = null;
    let unit = 2;
    let tags = 0;
    for (let entry = 0; entry < count; entry += 1) {
      const at = ifd + 2 + entry * 12;
      const tag = view.getUint16(at, little);
      const type = view.getUint16(at + 2, little);
      if (tag !== TAG_ORIENTATION) tags += 1;
      if (type === TYPE_SHORT && tag === TAG_ORIENTATION) {
        const value = view.getUint16(at + 8, little);
        if (isOrientation(value)) orientation = value;
      } else if (type === TYPE_SHORT && tag === TAG_RESOLUTION_UNIT) {
        unit = view.getUint16(at + 8, little);
      } else if (type === TYPE_RATIONAL && (tag === TAG_X_RESOLUTION || tag === TAG_Y_RESOLUTION)) {
        const offset = view.getUint32(at + 8, little);
        const denominator = view.getUint32(offset + 4, little);
        const value = denominator === 0 ? null : view.getUint32(offset, little) / denominator;
        if (tag === TAG_X_RESOLUTION) xResolution = value;
        else yResolution = value;
      }
    }
    const nextIfd = view.getUint32(ifd + 2 + count * 12, little);
    return {
      orientation,
      density: exifDensity(xResolution, yResolution ?? xResolution, unit),
      orientationOnly: tags === 0 && nextIfd === 0,
    };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function exifDensity(x: number | null, y: number | null, unit: number): Density | null {
  if (x === null || y === null || x <= 0 || y <= 0) return null;
  if (unit === 2) return { x: Math.round(x), y: Math.round(y) };
  if (unit === 3) return { x: Math.round(x * 2.54), y: Math.round(y * 2.54) };
  return null;
}

function segmentBytes(marker: number, payload: Uint8Array): Uint8Array {
  return concatBytes([Uint8Array.of(0xff, marker), u16be(payload.length + 2), payload]);
}

function rebuild(
  bytes: Uint8Array,
  layout: JpegLayout,
  segments: readonly JpegSegment[],
): Uint8Array {
  return concatBytes([
    Uint8Array.of(0xff, SOI),
    ...segments.map((segment) => segmentBytes(segment.marker, segment.payload)),
    bytes.subarray(layout.scanStart, layout.end),
  ]);
}

/**
 * Removes Exif (including GPS), XMP, IPTC, comments, thumbnails and any data after the end of the
 * image. Keeps what changes how the image looks: JFIF, the ICC colour profile and the Adobe
 * colour transform.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array | null {
  const layout = parseJpeg(bytes);
  if (layout === null) return null;
  return rebuild(bytes, layout, layout.segments.filter(isImageSegment));
}

/** Highest density a JFIF header can state. */
export const MAX_JFIF_DENSITY = 0xffff;

function jfifPayload(dpi: number, previous: Uint8Array | null): Uint8Array {
  const payload = new Uint8Array(14);
  payload.set(asciiBytes('JFIF\0'), 0);
  // Version 1.02 unless the file already says otherwise.
  payload.set(previous === null ? [1, 2] : previous.subarray(5, 7), 5);
  const view = dataView(payload);
  view.setUint8(7, 1);
  view.setUint16(8, dpi);
  view.setUint16(10, dpi);
  // No JFIF thumbnail (its pixel data would follow the header).
  return payload;
}

/** Sets the JFIF density to `dpi` dots per inch, adding a JFIF header when there is none. */
export function setJpegDensity(bytes: Uint8Array, dpi: number): Uint8Array | null {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > MAX_JFIF_DENSITY) return null;
  const layout = parseJpeg(bytes);
  if (layout === null) return null;
  const index = layout.segments.findIndex(
    (segment) => segment.marker === APP0 && isJfif(segment.payload),
  );
  const existing = layout.segments[index];
  const jfif = { marker: APP0, payload: jfifPayload(dpi, existing?.payload ?? null) };
  const segments = [...layout.segments];
  if (existing === undefined) segments.unshift(jfif);
  else segments[index] = jfif;
  return rebuild(bytes, layout, segments);
}

/** Smallest comment segment: marker and length field with an empty payload. */
export const MIN_PADDING = 4;

/**
 * Adds exactly `extra` bytes as comment segments before the first scan, the last-resort way to
 * reach a minimum file size (AGENTS.md §7). Comments do not change the image.
 */
export function padJpeg(bytes: Uint8Array, extra: number): Uint8Array | null {
  if (!Number.isInteger(extra) || extra < MIN_PADDING) return null;
  const layout = parseJpeg(bytes);
  if (layout === null) return null;
  const comments: JpegSegment[] = [];
  let remaining = extra;
  while (remaining > 0) {
    let take = Math.min(remaining, MAX_PAYLOAD + MIN_PADDING);
    // Never leave a remainder too small to be a segment of its own.
    if (remaining - take > 0 && remaining - take < MIN_PADDING) take = remaining - MIN_PADDING;
    comments.push({ marker: COM, payload: new Uint8Array(take - MIN_PADDING).fill(0x20) });
    remaining -= take;
  }
  return concatBytes([
    bytes.subarray(0, layout.scanStart),
    ...comments.map((segment) => segmentBytes(segment.marker, segment.payload)),
    bytes.subarray(layout.scanStart),
  ]);
}

/**
 * Pads by at least `atLeast` and at most `atMost` bytes (comment segments have a minimum size),
 * or returns null when there is no room.
 */
export function padJpegWithin(
  bytes: Uint8Array,
  atLeast: number,
  atMost: number,
): Uint8Array | null {
  const extra = Math.max(atLeast, MIN_PADDING);
  return extra <= atMost ? padJpeg(bytes, extra) : null;
}

/**
 * Writes an Exif header that holds only the orientation tag. Used to find out whether a browser
 * applies orientation when it decodes (see decode.ts) and to build test images.
 */
export function setJpegOrientation(bytes: Uint8Array, orientation: Orientation): Uint8Array | null {
  const layout = parseJpeg(bytes);
  if (layout === null) return null;
  const tiff = new Uint8Array(26);
  const view = dataView(tiff);
  tiff.set(asciiBytes('MM'), 0);
  view.setUint16(2, 42);
  view.setUint32(4, 8);
  view.setUint16(8, 1);
  view.setUint16(10, TAG_ORIENTATION);
  view.setUint16(12, TYPE_SHORT);
  view.setUint32(14, 1);
  view.setUint16(18, orientation);
  // Offset of the next IFD: none.
  view.setUint32(22, 0);
  const exif: JpegSegment = { marker: APP1, payload: concatBytes([asciiBytes('Exif\0\0'), tiff]) };
  const segments = layout.segments.filter(
    (segment) => !(segment.marker === APP1 && isExif(segment.payload)),
  );
  const jfif = segments.findIndex((segment) => segment.marker === APP0 && isJfif(segment.payload));
  segments.splice(jfif + 1, 0, exif);
  return rebuild(bytes, layout, segments);
}
