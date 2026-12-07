/**
 * pdf.js in Node as an independent reader of the PDFs the engine writes: page count, displayed
 * page sizes, text and metadata. Its worker code runs in this thread.
 */
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';

Reflect.set(globalThis, 'pdfjsWorker', worker);

export interface PdfjsPage {
  /** Displayed size in points, after /Rotate. */
  readonly width: number;
  readonly height: number;
  readonly text: string;
}

export interface PdfjsSummary {
  readonly pages: readonly PdfjsPage[];
  /** The document information entries that are set. */
  readonly info: readonly string[];
  readonly hasXmp: boolean;
}

const INFO_KEYS = [
  'Title',
  'Author',
  'Subject',
  'Keywords',
  'Creator',
  'Producer',
  'CreationDate',
  'ModDate',
] as const;

export async function readWithPdfjs(bytes: Uint8Array): Promise<PdfjsSummary> {
  // pdf.js takes ownership of the buffer it is given.
  const task = getDocument({ data: bytes.slice(), verbosity: VerbosityLevel.ERRORS });
  const document = await task.promise;
  try {
    const pages: PdfjsPage[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const text = content.items.map((item) => ('str' in item ? item.str : '')).join('');
      pages.push({ width, height, text });
    }
    const { info, metadata } = await document.getMetadata();
    // Typed as always present, but null when the file has no XMP packet.
    const xmp: unknown = metadata;
    return {
      pages,
      info: INFO_KEYS.filter((key) => Reflect.get(info, key) !== undefined),
      hasXmp: xmp !== null,
    };
  } finally {
    await task.destroy();
  }
}
