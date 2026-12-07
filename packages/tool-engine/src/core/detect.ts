/**
 * File type detection by magic bytes (AGENTS.md §7): the name and the type the browser reports
 * are never trusted.
 */
import { ascii, asciiBytes, dataView, hasPrefix, indexOfBytes } from './bytes';

export const FILE_KINDS = ['jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'avif', 'pdf'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export type ImageKind = Exclude<FileKind, 'pdf'>;
export const IMAGE_KINDS: readonly ImageKind[] = FILE_KINDS.filter(
  (kind): kind is ImageKind => kind !== 'pdf',
);

export const MIME_TYPES: Readonly<Record<FileKind, string>> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  avif: 'image/avif',
  pdf: 'application/pdf',
};

/** Names people know the formats by, used in messages ("Use JPG, PNG, …"). */
export const KIND_LABELS: Readonly<Record<FileKind, string>> = {
  jpeg: 'JPG',
  png: 'PNG',
  webp: 'WebP',
  gif: 'GIF',
  bmp: 'BMP',
  heic: 'HEIC',
  avif: 'AVIF',
  pdf: 'PDF',
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const;
const PDF_HEADER = asciiBytes('%PDF-');
/** PDF readers accept the header anywhere in the first 1024 bytes (ISO 32000-2 Annex H.3). */
const PDF_HEADER_WINDOW = 1024;

const AVIF_BRANDS: ReadonlySet<string> = new Set(['avif', 'avis']);
const HEIC_BRANDS: ReadonlySet<string> = new Set([
  'heic',
  'heix',
  'heim',
  'heis',
  'hevc',
  'hevx',
  'hevm',
  'hevs',
]);
/** Generic HEIF brands: the compatible brands say whether the image is AVIF or HEIC. */
const HEIF_BRANDS: ReadonlySet<string> = new Set(['mif1', 'msf1', 'mif2']);

export function detectFileKind(bytes: Uint8Array): FileKind | null {
  if (hasPrefix(bytes, JPEG_SIGNATURE)) return 'jpeg';
  if (hasPrefix(bytes, PNG_SIGNATURE)) return 'png';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp';
  const gif = ascii(bytes, 0, 6);
  if (gif === 'GIF87a' || gif === 'GIF89a') return 'gif';
  if (ascii(bytes, 0, 2) === 'BM' && bytes.length >= 26) return 'bmp';
  if (ascii(bytes, 4, 4) === 'ftyp') return heifKind(bytes);
  if (indexOfBytes(bytes, PDF_HEADER, 0, PDF_HEADER_WINDOW) !== -1) return 'pdf';
  return null;
}

/** AVIF or HEIC from an ISO-BMFF `ftyp` box; null for other ISO-BMFF files (MP4, MOV, …). */
function heifKind(bytes: Uint8Array): FileKind | null {
  // The caller saw 'ftyp' at offset 4, so the 32-bit box size before it is present.
  const end = Math.min(dataView(bytes).getUint32(0), bytes.length);
  const major = ascii(bytes, 8, 4);
  const compatible: string[] = [];
  for (let offset = 16; offset + 4 <= end; offset += 4) compatible.push(ascii(bytes, offset, 4));
  if (AVIF_BRANDS.has(major)) return 'avif';
  if (HEIC_BRANDS.has(major)) return 'heic';
  if (!HEIF_BRANDS.has(major) && !compatible.some((brand) => HEIF_BRANDS.has(brand))) return null;
  if (compatible.some((brand) => AVIF_BRANDS.has(brand))) return 'avif';
  return 'heic';
}
