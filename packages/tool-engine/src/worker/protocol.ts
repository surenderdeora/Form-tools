/**
 * What crosses between a tool page and the engine worker (AGENTS.md §7): task names with their
 * inputs and outputs, what a thread can do, and outcomes in a form that survives
 * structured cloning. Types and small helpers only, so the page loads no engine code from here.
 */
import type { SerializedAppError } from '@formtools/shared/errors';
import type { DensityChange } from '../image/dpi';
import type { NameDateJob } from '../image/name-date';
import type { ImageResult } from '../image/pipeline';
import type { ImageJob } from '../image/plan';
import type { Orientation } from '../image/orientation';
import type { ImageRequirements, ImageVerdict } from '../image/verdict';
import type { SignatureJob, SignatureResult } from '../image/signature';
import type { CompressPdfJob } from '../pdf/compress';
import type { ImagesToPdfJob } from '../pdf/from-images';
import type { LosslessJob } from '../pdf/lossless';
import type { PdfResult } from '../pdf/output';
import type { PdfjsAssets } from '../pdf/pdfjs';
import type { SizedPdf } from '../pdf/raster';
import type { PdfPart, SplitPlan } from '../pdf/split';
import type { PageImage, PdfToImagesJob } from '../pdf/to-images';
import type { FontSource } from '../text/fonts';
import type { ZipEntry } from '../zip/zip';

/** How many steps of a task are done, of how many. */
export type ProgressListener = (done: number, total: number) => void;

/**
 * Inputs of each task. Size limits come from Settings (AGENTS.md §7); URLs of fonts and pdf.js
 * data must be absolute, because a worker resolves relative URLs against its own script.
 */
export interface TaskInputs {
  readonly image: {
    readonly file: Uint8Array;
    readonly job: ImageJob;
    readonly maxBytes: number;
    /** Turns and mirroring of the upright photo; the job's crop is measured in the result. */
    readonly turn?: Orientation | undefined;
  };
  readonly signature: {
    readonly file: Uint8Array;
    readonly job: SignatureJob;
    readonly maxBytes: number;
  };
  readonly nameDate: {
    readonly file: Uint8Array;
    readonly job: NameDateJob;
    readonly fonts: readonly FontSource[];
    readonly maxBytes: number;
  };
  readonly dpi: { readonly file: Uint8Array; readonly dpi: number; readonly maxBytes: number };
  readonly check: {
    readonly file: Uint8Array;
    readonly requirements: ImageRequirements;
    readonly maxBytes: number;
  };
  readonly pdfLossless: {
    readonly file: Uint8Array;
    readonly job: LosslessJob;
    readonly maxBytes: number;
  };
  readonly pdfCompress: {
    readonly file: Uint8Array;
    readonly job: CompressPdfJob;
    readonly assets: PdfjsAssets;
    readonly maxBytes: number;
  };
  readonly pdfToImages: {
    readonly file: Uint8Array;
    readonly job: PdfToImagesJob;
    readonly assets: PdfjsAssets;
    readonly maxBytes: number;
  };
  readonly imagesToPdf: {
    readonly files: readonly Uint8Array[];
    readonly job: ImagesToPdfJob;
    /** Limit for all the images together. */
    readonly maxBytes: number;
    /** Limit for each image. */
    readonly imageMaxBytes: number;
  };
  readonly pdfMerge: { readonly files: readonly Uint8Array[]; readonly maxBytes: number };
  readonly pdfSplit: {
    readonly file: Uint8Array;
    readonly plan: SplitPlan;
    readonly maxBytes: number;
  };
  readonly zip: { readonly entries: readonly ZipEntry[] };
}

export interface TaskOutputs {
  readonly image: ImageResult;
  readonly signature: SignatureResult;
  readonly nameDate: ImageResult;
  readonly dpi: DensityChange;
  readonly check: ImageVerdict;
  readonly pdfLossless: PdfResult;
  readonly pdfCompress: SizedPdf;
  readonly pdfToImages: readonly PageImage[];
  readonly imagesToPdf: SizedPdf;
  readonly pdfMerge: PdfResult;
  readonly pdfSplit: readonly PdfPart[];
  readonly zip: Uint8Array;
}

export type TaskName = keyof TaskInputs;

/** What a thread needs for some tasks: a 2D canvas, and fonts for text drawn on canvases. */
export type Capability = 'canvas' | 'fonts';
export type ThreadCapabilities = Readonly<Record<Capability, boolean>>;

/**
 * What each task needs from the thread it runs in. A worker without OffscreenCanvas (Safari
 * before 16.4) or without a font set leaves those tasks to the main thread.
 */
export const TASK_NEEDS: Readonly<Record<TaskName, readonly Capability[]>> = {
  image: ['canvas'],
  signature: ['canvas'],
  nameDate: ['canvas', 'fonts'],
  dpi: [],
  check: [],
  pdfLossless: [],
  pdfCompress: ['canvas'],
  pdfToImages: ['canvas'],
  imagesToPdf: ['canvas'],
  pdfMerge: [],
  pdfSplit: [],
  zip: [],
};

export function isTaskName(value: unknown): value is TaskName {
  return typeof value === 'string' && Object.hasOwn(TASK_NEEDS, value);
}

/** Whether a thread that can do `capabilities` can run task `name`. */
export function canRunIn(name: TaskName, capabilities: ThreadCapabilities): boolean {
  return TASK_NEEDS[name].every((need) => capabilities[need]);
}

export function isThreadCapabilities(value: unknown): value is ThreadCapabilities {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'canvas') === 'boolean' &&
    typeof Reflect.get(value, 'fonts') === 'boolean'
  );
}

/** A task's result as it crosses threads: errors travel as their code and details. */
export type TaskOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: SerializedAppError };

/**
 * A progress report as the worker posts it, on the channel that carries comlink's messages: it
 * arrives before the task's result, and comlink ignores it because it has no call id.
 */
export interface ProgressMessage {
  readonly progress: readonly [number, number];
}

export function progressMessage(done: number, total: number): ProgressMessage {
  return { progress: [done, total] };
}

/** The [done, total] of a progress report, or null for any other message. */
export function readProgress(data: unknown): readonly [number, number] | null {
  if (typeof data !== 'object' || data === null || !('progress' in data)) return null;
  const { progress } = data;
  if (!Array.isArray(progress) || progress.length !== 2) return null;
  const done: unknown = progress[0];
  const total: unknown = progress[1];
  return typeof done === 'number' && typeof total === 'number' ? [done, total] : null;
}

/**
 * The buffers inside `value` (Uint8Arrays and other views, in objects and arrays), each listed
 * once, to move instead of copy: a phone has no memory to spare for a second copy of a 100 MB
 * PDF. The views stop working on the sending side.
 */
export function transferables(value: unknown): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  const seen = new Set<object>();
  const visit = (item: unknown): void => {
    if (typeof item !== 'object' || item === null || seen.has(item)) return;
    seen.add(item);
    if (ArrayBuffer.isView(item)) {
      // A SharedArrayBuffer cannot be moved; it is shared anyway.
      if (item.buffer instanceof ArrayBuffer) buffers.add(item.buffer);
      return;
    }
    for (const child of Object.values(item)) visit(child);
  };
  visit(value);
  return [...buffers];
}
