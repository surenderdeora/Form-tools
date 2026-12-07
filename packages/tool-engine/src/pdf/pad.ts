/**
 * Padding for portals that ask for a minimum file size, as the image tools pad JPEGs (AGENTS.md
 * §7): a stream of spaces that nothing refers to, which PDF readers skip, brings the file up to
 * the minimum. Pages and everything they show are untouched.
 */
import { PDFRawStream } from 'pdf-lib';
import { isWithinRange, type ByteRange } from '@formtools/shared/units';
import { documentPdfaPart } from './clean';
import { openPdf, savePdf } from './open';

/** Bytes a filler object adds besides its contents (object header, dictionary, keywords). */
const FILLER_OVERHEAD = 64;
/** Each attempt corrects by the bytes still missing or over; changes in digit counts settle fast. */
const MAX_ATTEMPTS = 6;

/**
 * `bytes` (a file the engine wrote) grown into `range`, or null when no filler size lands in it.
 */
export async function padPdf(bytes: Uint8Array, range: ByteRange): Promise<Uint8Array | null> {
  const opened = await openPdf(bytes, { maxBytes: Number.POSITIVE_INFINITY });
  if (!opened.ok) return null;
  const document = opened.value;
  const { context } = document;
  // PDF/A-1 forbids object streams, so its files are saved without them (ADR-0058).
  const objectStreams = documentPdfaPart(document) !== 1;
  const ref = context.nextRef();
  let filler = Math.max(0, range.minBytes - bytes.length - FILLER_OVERHEAD);
  for (let attempt = 0; attempt < MAX_ATTEMPTS && filler >= 0; attempt += 1) {
    context.assign(ref, PDFRawStream.of(context.obj({}), new Uint8Array(filler).fill(0x20)));
    const padded = await savePdf(document, objectStreams);
    if (isWithinRange(padded.length, range)) return padded;
    filler +=
      padded.length < range.minBytes
        ? range.minBytes - padded.length
        : range.maxBytes - padded.length;
  }
  return null;
}
