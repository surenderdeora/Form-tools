import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asciiBytes, concatBytes, indexOfBytes } from '../core/bytes';
import { pngChunk } from '../test-support/bytes';
import { FIXTURES, PATTERN_SIZE } from '../test-support/fixtures';
import { decodeWithSharp, readFixture, sharpMetadata } from '../test-support/node';
import { parsePng, pixelsPerMeter, readPngInfo, setPngDensity, stripPngMetadata } from './png';

/** Inserts chunks after IHDR and appends trailing bytes. */
function withChunks(
  bytes: Uint8Array,
  chunks: readonly Uint8Array[],
  trailing: Uint8Array = new Uint8Array(0),
): Uint8Array {
  const afterHeader = 8 + 25;
  return concatBytes([
    bytes.subarray(0, afterHeader),
    ...chunks,
    bytes.subarray(afterHeader),
    trailing,
  ]);
}

describe('reading PNG headers', () => {
  it('reads size, alpha, colour type and density', () => {
    expect(readPngInfo(readFixture(FIXTURES.transparent))).toMatchObject({
      ...PATTERN_SIZE,
      hasAlpha: true,
      colorType: 6,
      animated: false,
      // libvips writes 1 pixel per millimetre (25.4 dpi) when nothing else is set.
      density: { x: 25, y: 25 },
    });
    expect(readPngInfo(readFixture(FIXTURES.pngDensity))?.density).toEqual({ x: 300, y: 300 });
    expect(readPngInfo(readFixture(FIXTURES.tinyPng))).toMatchObject({ width: 1, height: 1 });
  });

  it('notices transparency chunks, animation and metadata', () => {
    const tiny = readFixture(FIXTURES.tinyPng);
    const marked = withChunks(tiny, [
      pngChunk('tRNS', Uint8Array.of(0, 0, 0, 0, 0, 0)),
      pngChunk('acTL', new Uint8Array(8)),
      pngChunk('tEXt', asciiBytes('Comment\0hello')),
    ]);
    expect(readPngInfo(marked)).toMatchObject({
      hasAlpha: true,
      animated: true,
      hasMetadata: true,
    });
  });

  it('ignores densities without a unit and rejects broken headers', () => {
    const tiny = readFixture(FIXTURES.tinyPng);
    const aspectOnly = new Uint8Array(9);
    new DataView(aspectOnly.buffer).setUint32(0, 1);
    new DataView(aspectOnly.buffer).setUint32(4, 1);
    expect(readPngInfo(withChunks(tiny, [pngChunk('pHYs', aspectOnly)]))?.density).toBeNull();
    expect(
      readPngInfo(withChunks(tiny, [pngChunk('pHYs', new Uint8Array(4))]))?.density,
    ).toBeNull();
    const zero = Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 0, 1);
    expect(readPngInfo(withChunks(tiny, [pngChunk('pHYs', zero)]))?.density).toBeNull();
    expect(parsePng(readFixture(FIXTURES.photo))).toBeNull();
    const noHeader = concatBytes([tiny.subarray(0, 8), pngChunk('IEND', new Uint8Array(0))]);
    expect(parsePng(noHeader)).toBeNull();
    const zeroWidth = new Uint8Array(tiny);
    zeroWidth.set([0, 0, 0, 0], 16);
    expect(readPngInfo(zeroWidth)).toBeNull();
  });

  it('reads a truncated file as incomplete', () => {
    const transparent = readFixture(FIXTURES.transparent);
    const truncated = transparent.subarray(0, transparent.length - 12);
    expect(parsePng(truncated)?.complete).toBe(false);
    expect(readPngInfo(truncated)?.width).toBe(PATTERN_SIZE.width);
    expect(setPngDensity(truncated, 300)).toBeNull();
    expect(stripPngMetadata(truncated)).toBeNull();
  });
});

describe('writing PNG metadata', () => {
  it('round-trips realistic densities through pixels per metre', () => {
    const tiny = readFixture(FIXTURES.tinyPng);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), (dpi) => {
        const written = setPngDensity(tiny, dpi);
        return written !== null && readPngInfo(written)?.density?.x === dpi;
      }),
    );
    expect(pixelsPerMeter(300)).toBe(11811);
  });

  it('writes valid chunks that libvips reads and replaces an existing density', async () => {
    // libvips reads an eXIf resolution before pHYs, so the Exif chunk goes first.
    const withDensity = stripPngMetadata(readFixture(FIXTURES.pngDensity)) ?? new Uint8Array();
    const written = setPngDensity(withDensity, 96);
    if (written === null) throw new Error('density failed');
    expect((await sharpMetadata(written)).density).toBe(96);
    expect(parsePng(written)?.chunks.filter((chunk) => chunk.type === 'pHYs')).toHaveLength(1);
    expect(await decodeWithSharp(written)).toEqual(await decodeWithSharp(withDensity));
    expect(setPngDensity(withDensity, 0)).toBeNull();
    expect(setPngDensity(withDensity, 1.5)).toBeNull();
  });

  it('removes text, Exif and time chunks and trailing data', async () => {
    const tiny = readFixture(FIXTURES.tinyPng);
    const marked = withChunks(
      tiny,
      [
        pngChunk('tEXt', asciiBytes('Author\0Someone')),
        pngChunk('eXIf', asciiBytes('MM\0*')),
        pngChunk('tIME', new Uint8Array(7)),
      ],
      asciiBytes('trailing'),
    );
    const stripped = stripPngMetadata(marked);
    if (stripped === null) throw new Error('strip failed');
    expect(indexOfBytes(stripped, asciiBytes('Someone'))).toBe(-1);
    expect(indexOfBytes(stripped, asciiBytes('trailing'))).toBe(-1);
    expect(readPngInfo(stripped)?.hasMetadata).toBe(false);
    expect(await decodeWithSharp(stripped)).toEqual(await decodeWithSharp(tiny));
  });
});
