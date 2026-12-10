/**
 * File names and sizes as the workspace shows them (AGENTS.md §6–7). Download names follow
 * `{tool}-{w}x{h}-{kb}kb.{ext}`, with `-page-3` or `-part-2` after the tool for the files of a
 * result that has several; KB in a name is rounded up from 1000-byte KB, so a name never states
 * less than the file holds.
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

/** Which page or part of a result a file holds, when the result has several files. */
export interface FilePart {
  readonly kind: 'page' | 'part';
  readonly number: number;
}

function partName(part: FilePart | undefined): string {
  return part === undefined ? '' : `-${part.kind}-${String(part.number)}`;
}

export function imageFileName(
  tool: string,
  image: {
    readonly width: number;
    readonly height: number;
    readonly bytes: number;
    readonly format: OutputFormat;
  },
  part?: FilePart,
): string {
  const size = `${String(image.width)}x${String(image.height)}`;
  const kb = String(kbForName(image.bytes));
  return `${tool}${partName(part)}-${size}-${kb}kb.${FILE_EXTENSIONS[image.format]}`;
}

export function pdfFileName(tool: string, bytes: number, part?: FilePart): string {
  return `${tool}${partName(part)}-${String(kbForName(bytes))}kb.${FILE_EXTENSIONS.pdf}`;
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
