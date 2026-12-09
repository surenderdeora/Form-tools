/**
 * Size and length units. Portals disagree on whether "1 KB" means 1000 or 1024 bytes, so the
 * product always satisfies both readings (AGENTS.md §7):
 *   maxBytes = maxKB × 1000  (also ≤ maxKB × 1024)
 *   minBytes = minKB × 1024  (also ≥ minKB × 1000)
 */

export const KB_MAX_FACTOR = 1000;
export const KB_MIN_FACTOR = 1024;

export interface ByteRange {
  readonly minBytes: number;
  readonly maxBytes: number;
}

/** Decimals of a limit that are kept exact; products stay far below 2^53 with them. */
const KB_DECIMALS = 6;

/**
 * `kb × bytesPerKb` exactly. Limits are decimals such as 2.01 KB, which binary numbers hold only
 * approximately (2.01 × 1000 is 2009.9999999999998), so the product is rounded to the decimals
 * the limit is written with, which gives the exact value for limits with up to 6 decimals.
 */
function kbTimes(kb: number, bytesPerKb: number): number {
  const written = String(kb);
  const dot = written.indexOf('.');
  // Exponent forms ("1e-7") are far outside any limit a form sets.
  if (dot === -1 || written.includes('e')) return kb * bytesPerKb;
  const scale = 10 ** Math.min(written.length - dot - 1, KB_DECIMALS);
  return Math.round(kb * bytesPerKb * scale) / scale;
}

/** The most bytes a file of at most `kb` KB may have; 1 KB is 1000 bytes unless `bytesPerKb`. */
export function maxBytesForKb(kb: number, bytesPerKb: number = KB_MAX_FACTOR): number {
  return Math.floor(kbTimes(kb, bytesPerKb));
}

/** The fewest bytes a file of at least `kb` KB may have; 1 KB is 1024 bytes unless `bytesPerKb`. */
export function minBytesForKb(kb: number, bytesPerKb: number = KB_MIN_FACTOR): number {
  return Math.ceil(kbTimes(kb, bytesPerKb));
}

/** Byte range for "between minKb and maxKb"; returns null when the range is impossible. */
export function byteRangeForKb(minKb: number | undefined, maxKb: number): ByteRange | null {
  if (!Number.isFinite(maxKb) || maxKb <= 0) return null;
  const maxBytes = maxBytesForKb(maxKb);
  const minBytes = minKb === undefined || minKb <= 0 ? 0 : minBytesForKb(minKb);
  if (minBytes > maxBytes) return null;
  return { minBytes, maxBytes };
}

/** A range a job may ask for: finite, not negative, with room for at least one byte. */
export function isValidByteRange(range: ByteRange): boolean {
  return (
    Number.isFinite(range.minBytes) &&
    range.minBytes >= 0 &&
    range.maxBytes > 0 &&
    range.minBytes <= range.maxBytes
  );
}

export function isWithinRange(bytes: number, range: ByteRange): boolean {
  return bytes >= range.minBytes && bytes <= range.maxBytes;
}

/** Kilobytes as shown by most operating systems (1 KB = 1024 bytes), one decimal place. */
export function bytesToKb(bytes: number): number {
  return Math.round((bytes / KB_MIN_FACTOR) * 10) / 10;
}

const MEGABYTE = KB_MIN_FACTOR * KB_MIN_FACTOR;

/** Megabytes to one decimal, rounded up: a size just over a limit never reads as equal to it. */
export function megabytesUp(bytes: number): number {
  return Math.ceil((bytes / MEGABYTE) * 10) / 10;
}

/** Megabytes to one decimal, rounded down: a limit never reads as more than it allows. */
export function megabytesDown(bytes: number): number {
  return Math.floor((bytes / MEGABYTE) * 10) / 10;
}

/** Bucket used in analytics instead of exact sizes (never exact file sizes). */
export function sizeBucket(bytes: number): string {
  const kb = bytes / KB_MIN_FACTOR;
  const edges = [10, 20, 50, 100, 200, 500, 1024, 2048, 5120, 10240, 30720];
  for (const edge of edges) {
    if (kb < edge) return `<${edge}KB`;
  }
  return '>=30MB';
}

export const LENGTH_UNITS = ['px', 'cm', 'mm', 'in'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

export const MM_PER_INCH = 25.4;
const CM_PER_INCH = 2.54;

/** Converts a physical length to pixels at `dpi` (rounded to the nearest whole pixel). */
export function toPixels(value: number, unit: LengthUnit, dpi: number): number {
  switch (unit) {
    case 'px':
      return Math.round(value);
    case 'in':
      return Math.round(value * dpi);
    case 'cm':
      return Math.round((value / CM_PER_INCH) * dpi);
    case 'mm':
      return Math.round((value / MM_PER_INCH) * dpi);
  }
}

/** Converts pixels to a physical length at `dpi` (two decimal places). */
export function fromPixels(pixels: number, unit: LengthUnit, dpi: number): number {
  const inches = pixels / dpi;
  switch (unit) {
    case 'px':
      return pixels;
    case 'in':
      return Math.round(inches * 100) / 100;
    case 'cm':
      return Math.round(inches * CM_PER_INCH * 100) / 100;
    case 'mm':
      return Math.round(inches * MM_PER_INCH * 100) / 100;
  }
}
