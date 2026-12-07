/**
 * pdf.js, loaded on first use (AGENTS.md §15) and set up the way pdf.js sets up its own renderer
 * worker, so it runs inside the engine's Web Worker as well as on a page:
 *
 * - its worker code runs in this same thread: the engine already runs in a worker, and a second
 *   one would only load another copy of the parser;
 * - canvases come from OffscreenCanvas where it exists;
 * - no SVG filters: without them pdf.js computes soft masks itself;
 * - in a worker, the thread's own font set receives the fonts pdf.js loads, as in pdf.js's
 *   renderer worker. Fonts a PDF does not embed are drawn with the device's fonts.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type * as Pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas, type EngineCanvas, type EngineContext } from '../image/canvas';

export type PdfjsModule = typeof Pdfjs;
export type OpenParameters = NonNullable<Parameters<PdfjsModule['getDocument']>[0]>;

/**
 * Folders of pdf.js's own data, served by the site (each URL ends with "/"). The standard font
 * files are left out: two of them are GPL-licensed, and the device's fonts draw those faces.
 */
export interface PdfjsAssets {
  /** Binary CMaps (pdfjs-dist/cmaps), for text in fonts that are not embedded. */
  readonly cMapUrl: string;
  /** Image decoders (pdfjs-dist/wasm): JPEG 2000, JBIG2 and colour management. */
  readonly wasmUrl: string;
  /** ICC profiles (pdfjs-dist/iccs), for CMYK colours. */
  readonly iccUrl: string;
}

let loading: Promise<PdfjsModule> | null = null;

async function importPdfjs(): Promise<PdfjsModule> {
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  // pdf.js uses worker code found here instead of starting a worker of its own.
  Reflect.set(globalThis, 'pdfjsWorker', worker);
  return import('pdfjs-dist/legacy/build/pdf.mjs');
}

/** pdf.js, or PDF_RENDERER_UNSUPPORTED when it cannot load here (a later call tries again). */
export async function loadPdfjs(): Promise<Result<PdfjsModule, AppError>> {
  loading ??= importPdfjs();
  try {
    return ok(await loading);
  } catch (cause) {
    loading = null;
    return err(new AppError('PDF_RENDERER_UNSUPPORTED', undefined, { cause }));
  }
}

/** Thrown inside pdf.js when a canvas it needs cannot be allocated. */
export class CanvasLimitError extends Error {
  override readonly name = 'CanvasLimitError';
}

interface CanvasEntry {
  canvas: EngineCanvas | null;
  context: EngineContext | null;
}

/** The canvases pdf.js draws masks, patterns and groups on (its BaseCanvasFactory contract). */
export class EngineCanvasFactory {
  create(width: number, height: number): CanvasEntry {
    // pdf.js reads masks back with getImageData. Its sizes are whole pixels except in rare paths,
    // which a DOM canvas would truncate.
    const size = { width: Math.max(1, Math.trunc(width)), height: Math.max(1, Math.trunc(height)) };
    const created = createCanvas(size, { readback: true });
    if (!created.ok) throw new CanvasLimitError(`${width} × ${height}`);
    return { canvas: created.value.canvas, context: created.value.context };
  }

  reset(entry: CanvasEntry, width: number, height: number): void {
    if (entry.canvas === null) throw new Error('The canvas was already destroyed.');
    entry.canvas.width = width;
    entry.canvas.height = height;
  }

  destroy(entry: CanvasEntry): void {
    if (entry.canvas !== null) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    entry.canvas = null;
    entry.context = null;
  }
}

/**
 * No SVG filters (its renderer worker's WorkerFilterFactory): pdf.js then computes soft masks with
 * pixel arithmetic. Transfer functions, which only SVG filters apply, are left out; they are rare
 * outside print production files.
 */
export class NoFilterFactory {
  addFilter(): string {
    return 'none';
  }

  addHCMFilter(): string {
    return 'none';
  }

  addAlphaFilter(): string {
    return 'none';
  }

  addLuminosityFilter(): string {
    return 'none';
  }

  addKnockoutFilter(): string {
    return 'none';
  }

  addHighlightHCMFilter(): string {
    return 'none';
  }

  addSelectionHCMFilter(): string {
    return 'none';
  }

  addSelectionFilter(): string {
    return 'none';
  }

  createSelectionStyle(): null {
    return null;
  }

  destroy(): void {
    // Nothing was created.
  }
}

/** Parameters for opening `bytes` with pdf.js in this thread. */
export function openParameters(
  pdfjs: PdfjsModule,
  bytes: Uint8Array,
  assets: PdfjsAssets,
): OpenParameters {
  const parameters: OpenParameters = {
    // pdf.js takes over the buffer it is given, so it gets a copy.
    data: bytes.slice(),
    cMapUrl: assets.cMapUrl,
    cMapPacked: true,
    wasmUrl: assets.wasmUrl,
    iccUrl: assets.iccUrl,
    CanvasFactory: EngineCanvasFactory,
    FilterFactory: NoFilterFactory,
    disableWorkerRendering: true,
    enableXfa: false,
    stopAtErrors: false,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  };
  if (typeof document === 'undefined') {
    // pdf.js's renderer worker passes its global scope as the document whose font set receives
    // the fonts; the typings only name a DOM Document.
    Reflect.set(parameters, 'ownerDocument', globalThis);
  }
  return parameters;
}
