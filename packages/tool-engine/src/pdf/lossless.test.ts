import type { ByteRange } from '@formtools/shared/units';
import { PDFDict, PDFName, PDFNumber, PDFRawStream, PDFStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import {
  buildPdf,
  contentStreams,
  decodedText,
  handmadePdf,
  loadPdf,
  pdfText,
  signedPdf,
} from '../test-support/pdf';
import { readWithPdfjs } from '../test-support/pdfjs';
import { pdfaPart } from './clean';
import { compressPdfLossless } from './lossless';
import { openPdf } from './open';
import type { PdfResult } from './output';

async function lossless(bytes: Uint8Array, range: ByteRange | null = null): Promise<PdfResult> {
  const result = await compressPdfLossless(bytes, { range });
  if (!result.ok) throw new Error(`lossless re-save failed: ${result.error.code}`);
  return result.value;
}

function xmpPacket(declaration: string): string {
  return (
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">' +
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ' +
    `rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"${declaration}` +
    '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
  );
}

const XMP = { Type: 'Metadata', Subtype: 'XML' } as const;

describe('opening PDFs', () => {
  it('refuses empty, damaged, encrypted and other files', async () => {
    const cases: [string, string][] = [
      [FIXTURES.pdfEmpty, 'FILE_EMPTY'],
      [FIXTURES.pdfCorrupt, 'PDF_CORRUPT'],
      [FIXTURES.pdfEncrypted, 'PDF_ENCRYPTED'],
      [FIXTURES.pdfPassword, 'PDF_ENCRYPTED'],
      [FIXTURES.photo, 'FILE_TYPE_UNSUPPORTED'],
    ];
    for (const [name, code] of cases) {
      expect(await openPdf(readFixture(name))).toMatchObject({ ok: false, error: { code } });
    }
  });

  it('applies the size limit and refuses documents without pages', async () => {
    expect(await openPdf(readFixture(FIXTURES.pdfMultipage), { maxBytes: 10_000 })).toMatchObject({
      ok: false,
      error: { code: 'FILE_TOO_LARGE' },
    });
    const empty = await buildPdf((document) => {
      document.removePage(0);
    });
    expect(await openPdf(empty)).toMatchObject({ ok: false, error: { code: 'PDF_CORRUPT' } });
  });
});

describe('PDF/A detection', () => {
  it('reads the part from an attribute or an element', () => {
    expect(pdfaPart('<rdf:Description pdfaid:part="1" pdfaid:conformance="B"/>')).toBe(1);
    expect(pdfaPart("<rdf:Description pdfaid:part = ' 3 '/>")).toBe(3);
    expect(pdfaPart('<pdfaid:part>2</pdfaid:part>')).toBe(2);
    expect(pdfaPart('<pdfuaid:part>1</pdfuaid:part>')).toBeNull();
    expect(pdfaPart('<x:mypdfaid:part>1</x:mypdfaid:part>')).toBeNull();
    expect(pdfaPart('')).toBeNull();
  });
});

describe('lossless re-save', () => {
  it('drops metadata and leftovers and keeps every page as it was', async () => {
    const input = readFixture(FIXTURES.pdfMultipage);
    const before = await readWithPdfjs(input);
    expect(before.info).toContain('Author');
    expect(before.hasXmp).toBe(true);
    const { bytes, verdict, notices } = await lossless(input);
    // The 8 KB of random bytes nothing refers to are gone.
    expect(bytes.length).toBeLessThan(input.length - 8192);
    expect(verdict).toEqual({
      ok: true,
      bytes: bytes.length,
      pageCount: 3,
      checks: [{ kind: 'pages', ok: true, expected: 3, actual: 3 }],
    });
    expect(notices).toEqual([]);
    const after = await readWithPdfjs(bytes);
    expect(after).toEqual({ pages: before.pages, info: [], hasXmp: false });
    expect(pdfText(bytes)).toContain('/ObjStm');
  });

  it('checks the size it was asked for and refuses impossible ranges', async () => {
    const input = readFixture(FIXTURES.pdfMultipage);
    const tight = await lossless(input, { minBytes: 0, maxBytes: 1000 });
    expect(tight.verdict.ok).toBe(false);
    expect(tight.verdict.checks).toContainEqual({
      kind: 'bytes',
      ok: false,
      expected: { minBytes: 0, maxBytes: 1000 },
      actual: tight.bytes.length,
    });
    expect((await lossless(input, { minBytes: 0, maxBytes: 100_000 })).verdict.ok).toBe(true);
    expect(
      await compressPdfLossless(input, { range: { minBytes: 10, maxBytes: 5 } }),
    ).toMatchObject({ ok: false, error: { code: 'INPUT_INVALID' } });
  });

  it('changes nothing on a second pass, and says the file is not smaller', async () => {
    const once = await lossless(readFixture(FIXTURES.pdfMultipage));
    const twice = await lossless(once.bytes);
    expect(twice.notices).toEqual(['not-smaller']);
    expect(twice.bytes).toEqual(once.bytes);
  });

  it('deflates streams stored without compression, except tiny ones', async () => {
    const drawing = '20 20 m 180 180 l S\n'.repeat(400);
    const input = await buildPdf((document) => {
      const page = document.getPage(0).node;
      page.addContentStream(document.context.register(document.context.stream(drawing)));
      page.addContentStream(document.context.register(document.context.stream('q Q\n')));
    });
    const { bytes } = await lossless(input);
    expect(bytes.length).toBeLessThan(input.length - drawing.length / 2);
    const streams = contentStreams(await loadPdf(bytes), 0);
    const [, line, tiny] = streams;
    if (line === undefined || tiny === undefined) throw new Error('content streams missing');
    expect(line.dict.get(PDFName.of('Filter'))).toBe(PDFName.of('FlateDecode'));
    expect(decodedText(line)).toBe(drawing);
    expect(tiny.dict.has(PDFName.of('Filter'))).toBe(false);
    expect((await readWithPdfjs(bytes)).pages).toEqual([
      { width: 200, height: 200, text: 'Built' },
    ]);
  });

  it('removes private data, thumbnails and the XMP of any object', async () => {
    const input = await buildPdf((document) => {
      const { context } = document;
      const page = document.getPage(0).node;
      page.set(PDFName.of('Metadata'), context.register(context.stream(xmpPacket('/>'), XMP)));
      page.set(PDFName.of('PieceInfo'), context.obj({ Editor: { Private: 'Data' } }));
      const thumbnail = context.stream(new Uint8Array(300), {
        Width: 10,
        Height: 10,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
      });
      page.set(PDFName.of('Thumb'), context.register(thumbnail));
      document.catalog.set(PDFName.of('PieceInfo'), context.obj({ Editor: { Private: 'Data' } }));
    });
    const document = await loadPdf((await lossless(input)).bytes);
    const page = document.getPage(0).node;
    for (const key of ['Metadata', 'PieceInfo', 'Thumb']) {
      expect(page.has(PDFName.of(key))).toBe(false);
    }
    expect(document.catalog.has(PDFName.of('PieceInfo'))).toBe(false);
    const leftovers = document.context
      .enumerateIndirectObjects()
      .map(([, object]) => (object instanceof PDFStream ? object.dict : object))
      .filter((object) => object instanceof PDFDict)
      .filter((dict) => ['Metadata', 'Thumb'].some((key) => dict.has(PDFName.of(key))));
    expect(leftovers).toEqual([]);
    const streams = document.context
      .enumerateIndirectObjects()
      .filter(([, object]) => object instanceof PDFRawStream);
    // Only the page's own content stream is left.
    expect(streams).toHaveLength(1);
  });

  it('keeps the XMP of PDF/A files, and writes PDF/A-1 without object streams', async () => {
    const cases = [
      { declaration: ' pdfaid:part="1" pdfaid:conformance="B"/>', objectStreams: false },
      { declaration: '><pdfaid:part>2</pdfaid:part>', objectStreams: true },
    ];
    for (const { declaration, objectStreams } of cases) {
      const input = await buildPdf((document) => {
        document.setTitle('Archived');
        const packet = document.context.stream(xmpPacket(declaration), XMP);
        document.catalog.set(PDFName.of('Metadata'), document.context.register(packet));
      });
      const { bytes } = await lossless(input);
      const summary = await readWithPdfjs(bytes);
      expect(summary).toMatchObject({ info: [], hasXmp: true });
      const text = pdfText(bytes);
      expect(text.includes('/ObjStm')).toBe(objectStreams);
      // XMP stays plain text.
      expect(text).toContain(declaration);
    }
  });

  it('writes stream lengths directly and drops the objects that held them', async () => {
    const drawing = '20 20 m 180 180 l S';
    const input = handmadePdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>',
      `<< /Length 5 0 R >>
stream
${drawing}
endstream`,
      `${drawing.length}`,
    ]);
    expect((await readWithPdfjs(input)).pages).toHaveLength(1);
    const document = await loadPdf((await lossless(input)).bytes);
    const [content] = contentStreams(document, 0);
    expect(content?.dict.get(PDFName.of('Length'))).toEqual(PDFNumber.of(drawing.length));
    const numbers = document.context
      .enumerateIndirectObjects()
      .filter(([, object]) => object instanceof PDFNumber);
    expect(numbers).toEqual([]);
  });

  it('warns that a digital signature will show as invalid', async () => {
    for (const indirect of [true, false]) {
      const { notices } = await lossless(await signedPdf(indirect));
      expect(notices).toContain('signature-invalidated');
    }
  });

  it('treats XMP it cannot decode as not PDF/A', async () => {
    const input = await buildPdf((document) => {
      const packet = document.context.stream(xmpPacket(' pdfaid:part="1"/>'), {
        ...XMP,
        Filter: 'UnknownDecode',
      });
      document.catalog.set(PDFName.of('Metadata'), document.context.register(packet));
    });
    const { bytes } = await lossless(input);
    expect((await readWithPdfjs(bytes)).hasXmp).toBe(false);
    expect(pdfText(bytes)).toContain('/ObjStm');
  });
});
