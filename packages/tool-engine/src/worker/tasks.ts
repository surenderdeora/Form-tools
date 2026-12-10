/**
 * The engine's heavy work as named tasks (AGENTS.md §7): the table the worker runs, and the main
 * thread where a worker cannot do a task. Each task imports its engine on first use, so a tool
 * page downloads only the code its tool needs (AGENTS.md §15).
 */
import { AppError } from '@formtools/shared/errors';
import type { Result } from '@formtools/shared/result';
import type { DecodedImage, DecodeOptions } from '../image/decode';
import { canLoadFonts } from '../text/fonts';
import type {
  ProgressListener,
  TaskInputs,
  TaskName,
  TaskOutcome,
  TaskOutputs,
  ThreadCapabilities,
} from './protocol';

interface TaskDefinition<N extends TaskName> {
  /** Imports what the task runs, so it can start at once later. */
  readonly load: () => Promise<unknown>;
  readonly run: (
    input: TaskInputs[N],
    onProgress: ProgressListener,
  ) => Promise<Result<TaskOutputs[N], AppError>>;
}

type TaskTable = { readonly [N in TaskName]: TaskDefinition<N> };

const loadDecoding = () => Promise.all([import('../image/decode'), import('../image/canvas')]);
const loadImage = () => Promise.all([loadDecoding(), import('../image/pipeline')]);
const loadSignature = () => Promise.all([loadDecoding(), import('../image/signature')]);
const loadNameDate = () => Promise.all([loadDecoding(), import('../image/name-date')]);
const loadDpi = () => import('../image/dpi');
const loadCheck = () => import('../image/verdict');
const loadLossless = () => import('../pdf/lossless');
const loadMerge = () => import('../pdf/merge');
const loadSplit = () => import('../pdf/split');
const loadZip = () => import('../zip/zip');

/** Imports a module that draws PDF pages, and pdf.js with it (its largest dependency). */
async function withPdfjs<M>(load: () => Promise<M>): Promise<M> {
  const [modules, { loadPdfjs }] = await Promise.all([load(), import('../pdf/pdfjs')]);
  await loadPdfjs();
  return modules;
}

const loadCompress = () => withPdfjs(() => import('../pdf/compress'));
const loadToImages = () => withPdfjs(() => import('../pdf/to-images'));
const loadFromImages = () => import('../pdf/from-images');

/** Decodes the file, hands the picture to `work` and frees its canvas afterwards. */
async function withDecoded<T>(
  file: Uint8Array,
  options: DecodeOptions,
  work: (decoded: DecodedImage) => Promise<Result<T, AppError>>,
): Promise<Result<T, AppError>> {
  const [{ decodeImage }, { releaseCanvas }] = await loadDecoding();
  const decoded = await decodeImage(file, options);
  if (!decoded.ok) return decoded;
  try {
    return await work(decoded.value);
  } finally {
    releaseCanvas(decoded.value.image.canvas);
  }
}

const TASKS: TaskTable = {
  image: {
    load: loadImage,
    run: async ({ file, job, maxBytes, turn }) => {
      const [, { processImage }] = await loadImage();
      return withDecoded(file, { maxBytes, turn }, (decoded) => processImage(decoded, job));
    },
  },
  signature: {
    load: loadSignature,
    run: async ({ file, job, maxBytes }) => {
      const [, { processSignature }] = await loadSignature();
      return withDecoded(file, { maxBytes }, (decoded) => processSignature(decoded, job));
    },
  },
  nameDate: {
    load: loadNameDate,
    run: async ({ file, job, fonts, maxBytes }) => {
      const [, { processNameDate }] = await loadNameDate();
      return withDecoded(file, { maxBytes }, (decoded) => processNameDate(decoded, job, fonts));
    },
  },
  dpi: {
    load: loadDpi,
    run: async ({ file, dpi, maxBytes }) => (await loadDpi()).changeDensity(file, dpi, maxBytes),
  },
  check: {
    load: loadCheck,
    run: async ({ file, requirements, maxBytes }) =>
      (await loadCheck()).checkImageFile(file, requirements, maxBytes),
  },
  pdfLossless: {
    load: loadLossless,
    run: async ({ file, job, maxBytes }) =>
      (await loadLossless()).compressPdfLossless(file, job, { maxBytes }),
  },
  pdfCompress: {
    load: loadCompress,
    run: async ({ file, job, assets, maxBytes }, onProgress) =>
      (await loadCompress()).compressPdf(file, job, assets, { maxBytes, onProgress }),
  },
  pdfToImages: {
    load: loadToImages,
    run: async ({ file, job, assets, maxBytes }, onProgress) =>
      (await loadToImages()).pdfToImages(file, job, assets, { maxBytes, onProgress }),
  },
  imagesToPdf: {
    load: loadFromImages,
    run: async ({ files, job, maxBytes, imageMaxBytes }, onProgress) =>
      (await loadFromImages()).imagesToPdf(files, job, { maxBytes, imageMaxBytes, onProgress }),
  },
  pdfMerge: {
    load: loadMerge,
    run: async ({ files, maxBytes }, onProgress) =>
      (await loadMerge()).mergePdfs(files, { maxBytes, onProgress }),
  },
  pdfSplit: {
    load: loadSplit,
    run: async ({ file, plan, maxBytes }, onProgress) =>
      (await loadSplit()).splitPdf(file, plan, { maxBytes, onProgress }),
  },
  zip: {
    load: loadZip,
    run: async ({ entries }) => (await loadZip()).zipFiles(entries),
  },
};

/**
 * Runs a task. Anything thrown (a bug, or the browser running out of memory) becomes
 * PROCESSING_FAILED; errors travel as their code and details.
 */
export async function runTask<N extends TaskName>(
  name: N,
  input: TaskInputs[N],
  onProgress: ProgressListener,
): Promise<TaskOutcome<TaskOutputs[N]>> {
  try {
    const result = await TASKS[name].run(input, onProgress);
    return result.ok ? result : { ok: false, error: result.error.toJSON() };
  } catch (cause) {
    return { ok: false, error: new AppError('PROCESSING_FAILED', undefined, { cause }).toJSON() };
  }
}

/** Imports what a task needs ahead of time; a failure is left for the task itself to report. */
export async function prepareTask(name: TaskName): Promise<void> {
  try {
    await TASKS[name].load();
  } catch {
    // The task imports the same modules again and reports the failure when it runs.
  }
}

/** A 2D context on an OffscreenCanvas, and bitmaps to draw on it. */
function hasOffscreenCanvas2d(): boolean {
  if (typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') {
    return false;
  }
  try {
    return new OffscreenCanvas(1, 1).getContext('2d') !== null;
  } catch {
    return false;
  }
}

/** What this thread can do: a page always has canvases; a worker needs OffscreenCanvas. */
export function threadCapabilities(): ThreadCapabilities {
  return {
    canvas: typeof document !== 'undefined' || hasOffscreenCanvas2d(),
    fonts: canLoadFonts(),
  };
}
