/**
 * Lossless clean-up before a PDF is saved again (AGENTS.md §7, mode A). What goes: document
 * metadata (the Info dictionary and XMP packets, which hold authors, software and dates), private
 * application data (/PieceInfo), page thumbnails (/Thumb, viewers draw their own), and every
 * object nothing refers to (old revisions of edited files, leftovers). Streams stored without
 * compression are deflated. Page content, fonts and images keep their exact bytes.
 *
 * PDF/A files keep their XMP, which the standard requires.
 */
import { zlibSync } from 'fflate';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';

const NAMES = {
  metadata: PDFName.of('Metadata'),
  pieceInfo: PDFName.of('PieceInfo'),
  thumb: PDFName.of('Thumb'),
  type: PDFName.of('Type'),
  page: PDFName.of('Page'),
  filter: PDFName.of('Filter'),
  decodeParms: PDFName.of('DecodeParms'),
  externalFile: PDFName.of('F'),
  flate: PDFName.of('FlateDecode'),
} as const;

/** Streams shorter than this are not worth a filter. */
const MIN_DEFLATE_BYTES = 64;

/** The PDF/A part an XMP packet declares (`pdfaid:part`, as an attribute or an element), or null. */
export function pdfaPart(xmp: string): number | null {
  const match = /(?<![\w.-])pdfaid:part\s*(?:=\s*["']\s*(\d+)\s*["']|>\s*(\d+)\s*<)/u.exec(xmp);
  if (match === null) return null;
  return Number(match[1] ?? match[2]);
}

function streamText(object: PDFObject | undefined): string {
  if (!(object instanceof PDFRawStream)) return '';
  try {
    return new TextDecoder().decode(decodePDFRawStream(object).decode());
  } catch {
    // A filter pdf-lib cannot decode: the packet is unreadable, so it declares nothing.
    return '';
  }
}

/** The PDF/A part the document declares in its XMP, or null. */
export function documentPdfaPart(document: PDFDocument): number | null {
  return pdfaPart(streamText(document.catalog.lookup(NAMES.metadata)));
}

/**
 * Removes the metadata, private data and thumbnails described above. `keepXmp` keeps every XMP
 * packet (PDF/A).
 */
export function stripMetadata(document: PDFDocument, keepXmp: boolean): void {
  const { context } = document;
  delete context.trailerInfo.Info;
  for (const [, object] of context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) continue;
    dict.delete(NAMES.pieceInfo);
    if (!keepXmp) dict.delete(NAMES.metadata);
    if (dict.get(NAMES.type) === NAMES.page) dict.delete(NAMES.thumb);
  }
}

/** Deletes every indirect object that cannot be reached from the trailer. */
export function dropUnreachable(document: PDFDocument): void {
  const { context } = document;
  const { Root, Info, ID } = context.trailerInfo;
  const reachable = new Set<string>();
  const pending: PDFObject[] = [Root, Info, ID].filter((object) => object !== undefined);
  for (let object = pending.pop(); object !== undefined; object = pending.pop()) {
    if (object instanceof PDFRef) {
      if (reachable.has(object.tag)) continue;
      reachable.add(object.tag);
      const target = context.lookup(object);
      if (target !== undefined) pending.push(target);
    } else if (object instanceof PDFDict) {
      // Pushed one by one: spreading a huge array into push() overflows the stack.
      for (const value of object.values()) pending.push(value);
    } else if (object instanceof PDFArray) {
      for (const item of object.asArray()) pending.push(item);
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
    }
  }
  let largest = 0;
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (reachable.has(ref.tag)) largest = Math.max(largest, ref.objectNumber);
    else context.delete(ref);
  }
  // New objects (the object and cross-reference streams written on save) are numbered after the
  // largest one left, so the numbering has no gap at the end and saving again changes nothing.
  context.largestObjectNumber = largest;
}

/**
 * Deflates streams stored without any filter, when that makes them smaller. XMP packets stay
 * plain text, as PDF/A asks, and streams whose data lives in another file are left alone.
 */
export function deflatePlainStreams(document: PDFDocument): void {
  const { context } = document;
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const { dict, contents } = object;
    const skip =
      dict.has(NAMES.filter) ||
      dict.has(NAMES.decodeParms) ||
      dict.has(NAMES.externalFile) ||
      dict.get(NAMES.type) === NAMES.metadata ||
      contents.length < MIN_DEFLATE_BYTES;
    if (skip) continue;
    const packed = zlibSync(contents, { level: 9 });
    if (packed.length >= contents.length) continue;
    dict.set(NAMES.filter, NAMES.flate);
    context.assign(ref, PDFRawStream.of(dict, packed));
  }
}

/**
 * Gives every stream a direct /Length. pdf-lib writes direct lengths anyway, which would leave
 * length objects (`/Length 12 0 R`) in the file with nothing referring to them.
 */
export function directLengths(document: PDFDocument): void {
  for (const [, object] of document.context.enumerateIndirectObjects()) {
    if (object instanceof PDFStream) object.updateDict();
  }
}

/** Everything above, in the order that lets the later steps see what the earlier ones freed. */
export function tidy(document: PDFDocument, keepXmp: boolean): void {
  stripMetadata(document, keepXmp);
  directLengths(document);
  dropUnreachable(document);
  deflatePlainStreams(document);
}

const SIGNATURE_KEYS = [PDFName.of('ByteRange'), PDFName.of('Contents')] as const;

/**
 * Whether the document carries a digital signature (a dictionary with /ByteRange and /Contents).
 * A signature covers the exact bytes of the signed file, so it shows as invalid in any file a
 * tool writes from it.
 */
export function hasSignature(document: PDFDocument): boolean {
  const pending: PDFObject[] = [];
  for (const [, object] of document.context.enumerateIndirectObjects()) pending.push(object);
  for (let object = pending.pop(); object !== undefined; object = pending.pop()) {
    if (object instanceof PDFDict) {
      if (SIGNATURE_KEYS.every((key) => object.has(key))) return true;
      for (const value of object.values()) pending.push(value);
    } else if (object instanceof PDFArray) {
      for (const item of object.asArray()) pending.push(item);
    }
  }
  return false;
}
