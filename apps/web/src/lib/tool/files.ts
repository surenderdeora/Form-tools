/**
 * File names and sizes as the workspace shows them (AGENTS.md §6–7). Download names follow
 * `{tool}-{w}x{h}-{kb}kb.{ext}`; KB in a name is rounded up from 1000-byte KB, so a name never
 * states less than the file holds.
 */
import { KB_MAX_FACTOR } from '@formtools/shared/units';

export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'pdf' | 'zip';

export const FILE_EXTENSIONS: Readonly<Record<OutputFormat, string>> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  pdf: 'pdf',
  zip: 'zip',
};

/** The engine names the MIME types of the formats it reads and writes; a ZIP is the page’s own. */
export const ZIP_MIME = 'application/zip';

function kbForName(bytes: number): number {
  return Math.max(1, Math.ceil(bytes / KB_MAX_FACTOR));
}

export function imageFileName(
  tool: string,
  image: {
    readonly width: number;
    readonly height: number;
    readonly bytes: number;
    readonly format: OutputFormat;
  },
): string {
  const size = `${String(image.width)}x${String(image.height)}`;
  return `${tool}-${size}-${String(kbForName(image.bytes))}kb.${FILE_EXTENSIONS[image.format]}`;
}

export function pdfFileName(tool: string, bytes: number, part?: number): string {
  const suffix = part === undefined ? '' : `-part-${String(part)}`;
  return `${tool}${suffix}-${String(kbForName(bytes))}kb.${FILE_EXTENSIONS.pdf}`;
}

export function zipFileName(tool: string, count: number): string {
  return `${tool}-${String(count)}-files.${FILE_EXTENSIONS.zip}`;
}

/** A Blob of engine output, copying the bytes only when they live in shared memory. */
export function blobOf(bytes: Uint8Array, type: string): Blob {
  const part =
    bytes.buffer instanceof ArrayBuffer
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new Uint8Array(bytes);
  return new Blob([part], { type });
}
