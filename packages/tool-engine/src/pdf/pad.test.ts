import { PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { buildPdf, pdfText, XMP, xmpPacket } from '../test-support/pdf';
import { readWithPdfjs } from '../test-support/pdfjs';
import { compressPdfLossless } from './lossless';
import { padPdf } from './pad';

/** A file as the engine writes it: only the engine's own output is ever padded. */
async function engineFile(bytes: Uint8Array): Promise<Uint8Array> {
  const result = await compressPdfLossless(bytes, { range: null });
  if (!result.ok) throw new Error(`lossless re-save failed: ${result.error.code}`);
  return result.value.bytes;
}

async function pdfaFile(part: 1 | 2): Promise<Uint8Array> {
  return engineFile(
    await buildPdf((document) => {
      const packet = document.context.stream(xmpPacket(` pdfaid:part="${String(part)}"/>`), XMP);
      document.catalog.set(PDFName.of('Metadata'), document.context.register(packet));
    }),
  );
}

function padded(bytes: Uint8Array | null, minBytes: number, maxBytes: number): Uint8Array {
  if (bytes === null) throw new Error('not padded');
  expect(bytes.length).toBeGreaterThanOrEqual(minBytes);
  expect(bytes.length).toBeLessThanOrEqual(maxBytes);
  return bytes;
}

describe('padding a PDF up to a minimum size', () => {
  it('adds bytes that no page uses, so readers show the same pages', async () => {
    const input = await engineFile(readFixture(FIXTURES.pdfMultipage));
    const range = { minBytes: 10 * 1024, maxBytes: 20_000 };
    const output = padded(await padPdf(input, range), range.minBytes, range.maxBytes);
    expect(await readWithPdfjs(output)).toEqual(await readWithPdfjs(input));
    expect(pdfText(output)).toContain('/ObjStm');
  });

  it('keeps PDF/A-1 files free of object streams', async () => {
    for (const part of [1, 2] as const) {
      const input = await pdfaFile(part);
      const minBytes = input.length + 3000;
      const output = padded(
        await padPdf(input, { minBytes, maxBytes: minBytes + 1000 }),
        minBytes,
        minBytes + 1000,
      );
      expect(pdfText(output).includes('/ObjStm')).toBe(part !== 1);
      expect(await readWithPdfjs(output)).toMatchObject({ hasXmp: true });
    }
  });

  it('lands in narrow ranges, correcting in both directions', async () => {
    const input = await pdfaFile(1);
    for (const width of [0, 3, 40]) {
      const minBytes = input.length + 5000;
      padded(
        await padPdf(input, { minBytes, maxBytes: minBytes + width }),
        minBytes,
        minBytes + width,
      );
    }
  });

  it('returns null when no filler fits the range or the file cannot be opened', async () => {
    const input = await pdfaFile(1);
    const tooNarrow = { minBytes: input.length + 1, maxBytes: input.length + 2 };
    expect(await padPdf(input, tooNarrow)).toBeNull();
    expect(await padPdf(Uint8Array.of(1, 2, 3), { minBytes: 10, maxBytes: 20 })).toBeNull();
  });
});
