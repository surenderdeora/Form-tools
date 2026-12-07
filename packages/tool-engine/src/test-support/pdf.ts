/** Small PDFs built for one test, and pdf-lib helpers for looking inside the engine's output. */
import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFStream,
  PDFString,
} from 'pdf-lib';

/**
 * A one-page document (200 × 200 pt with the text "Built") after `edit`, saved with a classic
 * cross-reference table and no object streams.
 */
export async function buildPdf(
  edit: (document: PDFDocument) => void = () => undefined,
): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.addPage([200, 200]).drawText('Built', { x: 20, y: 100, size: 12 });
  edit(document);
  return document.save({ useObjectStreams: false, addDefaultPage: false });
}

/** An XMP packet whose rdf:Description ends with `declaration`, such as a PDF/A part number. */
export function xmpPacket(declaration: string): string {
  return (
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">' +
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ' +
    `rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"${declaration}` +
    '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
  );
}

/** The dictionary entries of an XMP metadata stream. */
export const XMP = { Type: 'Metadata', Subtype: 'XML' } as const;

export function loadPdf(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes, { updateMetadata: false });
}

/** The content streams of a page, in drawing order. */
export function contentStreams(document: PDFDocument, index: number): PDFRawStream[] {
  const contents = document.getPage(index).node.Contents();
  const items = contents instanceof PDFArray ? contents.asArray() : [contents];
  return items.map((item) => {
    const stream = document.context.lookup(item, PDFStream);
    if (!(stream instanceof PDFRawStream)) throw new Error('content stream is not a raw stream');
    return stream;
  });
}

export function decodedText(stream: PDFRawStream): string {
  return new TextDecoder().decode(decodePDFRawStream(stream).decode());
}

/** The file as Latin-1 text, for looking at its header and keywords. */
export function pdfText(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

/**
 * A PDF written by hand from object bodies numbered from 1, with a correct cross-reference table,
 * for structures pdf-lib never writes itself.
 */
export function handmadePdf(objects: readonly string[]): Uint8Array {
  let text = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const [index, body] of objects.entries()) {
    offsets.push(text.length);
    text += `${index + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = text.length;
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) text += `${String(offset).padStart(10, '0')} 00000 n \n`;
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(text);
}

/** A one-page document with a signature field whose signature is a direct or an indirect object. */
export function signedPdf(indirect: boolean): Promise<Uint8Array> {
  return buildPdf((document) => {
    const { context } = document;
    const signature = context.obj({
      Type: 'Sig',
      Filter: 'Adobe.PPKLite',
      SubFilter: 'adbe.pkcs7.detached',
      ByteRange: [0, 100, 200, 300],
    });
    signature.set(PDFName.of('Contents'), PDFHexString.of('00'.repeat(16)));
    const field = context.obj({ FT: 'Sig', T: PDFString.of('Signature1') });
    field.set(PDFName.of('V'), indirect ? context.register(signature) : signature);
    const form = context.obj({ SigFlags: 3 });
    form.set(PDFName.of('Fields'), context.obj([context.register(field)]));
    document.catalog.set(PDFName.of('AcroForm'), form);
  });
}
