/** PDF checks for the browser test suites: pages drawn with pdf.js, image streams by pdf-lib. */
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import type { CanvasPair } from '../image/canvas';
import { openForRendering } from '../pdf/render';
import { PDFJS_ASSETS } from './pdfjs-assets';

/** Every page of the file drawn at `dpi`. */
export async function drawnPages(bytes: Uint8Array, dpi: number): Promise<CanvasPair[]> {
  const opened = await openForRendering(bytes, PDFJS_ASSETS);
  if (!opened.ok) throw new Error(`open failed: ${opened.error.code}`);
  const pages: CanvasPair[] = [];
  for (let number = 1; number <= opened.value.pageCount; number += 1) {
    const rendered = await opened.value.render(number, dpi);
    if (!rendered.ok) throw new Error(`render failed: ${rendered.error.code}`);
    pages.push(rendered.value.image);
  }
  await opened.value.close();
  return pages;
}

/** The contents of the file's image streams, in the order they were added. */
export async function imageStreams(bytes: Uint8Array): Promise<Uint8Array[]> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  return document.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) =>
      object instanceof PDFRawStream &&
      object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')
        ? [object.contents]
        : [],
    );
}

/** Page sizes in points. */
export async function pageSizes(bytes: Uint8Array): Promise<{ width: number; height: number }[]> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  return document.getPages().map((page) => page.getSize());
}

export function near(
  actual: readonly number[],
  expected: readonly number[],
  tolerance: number,
): boolean {
  return expected.every((value, index) => Math.abs((actual[index] ?? -1) - value) <= tolerance);
}
