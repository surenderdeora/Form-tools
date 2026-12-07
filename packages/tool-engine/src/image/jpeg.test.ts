import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ascii, asciiBytes, concatBytes, indexOfBytes, u16be } from '../core/bytes';
import { FIXTURES, PATTERN_SIZE, PHOTO_SIZE } from '../test-support/fixtures';
import { decodeWithSharp, readFixture, sharpMetadata } from '../test-support/node';
import {
  MAX_JFIF_DENSITY,
  MIN_PADDING,
  padJpeg,
  parseJpeg,
  readJpegInfo,
  setJpegDensity,
  setJpegOrientation,
  stripJpegMetadata,
} from './jpeg';
import { ORIENTATIONS } from './orientation';

function markers(bytes: Uint8Array): number[] {
  return parseJpeg(bytes)?.segments.map((segment) => segment.marker) ?? [];
}

function contains(bytes: Uint8Array, text: string): boolean {
  return indexOfBytes(bytes, asciiBytes(text)) !== -1;
}

/** A JPEG whose first segment is replaced (to build files without JFIF, with Exif density…). */
function withSegments(
  bytes: Uint8Array,
  extra: readonly Uint8Array[],
  dropJfif: boolean,
): Uint8Array {
  const layout = parseJpeg(bytes);
  if (layout === null) throw new Error('not a JPEG');
  const kept = layout.segments.filter((segment) => !(dropJfif && segment.marker === 0xe0));
  return concatBytes([
    Uint8Array.of(0xff, 0xd8),
    ...extra,
    ...kept.map((segment) =>
      concatBytes([
        Uint8Array.of(0xff, segment.marker),
        u16be(segment.payload.length + 2),
        segment.payload,
      ]),
    ),
    bytes.subarray(layout.scanStart, layout.end),
  ]);
}

/** The file with its frame header changed to `marker` and `precision`; the scans are kept. */
function withFrame(bytes: Uint8Array, marker: number, precision: number): Uint8Array {
  const layout = parseJpeg(bytes);
  if (layout === null) throw new Error('not a JPEG');
  return concatBytes([
    Uint8Array.of(0xff, 0xd8),
    ...layout.segments.map((segment) => {
      const frame = segment.marker === 0xc0;
      const payload = frame
        ? Uint8Array.of(precision, ...segment.payload.subarray(1))
        : segment.payload;
      return concatBytes([
        Uint8Array.of(0xff, frame ? marker : segment.marker),
        u16be(payload.length + 2),
        payload,
      ]);
    }),
    bytes.subarray(layout.scanStart, layout.end),
  ]);
}

/** An Exif APP1 segment with the resolution tags (little-endian TIFF). */
function exifResolution(x: number, y: number, unit: number): Uint8Array {
  const tiff = new Uint8Array(8 + 2 + 3 * 12 + 4 + 16);
  const view = new DataView(tiff.buffer);
  tiff.set(asciiBytes('II'), 0);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 3, true);
  const values = 8 + 2 + 3 * 12 + 4;
  const entries: [number, number, number][] = [
    [0x011a, 5, values],
    [0x011b, 5, values + 8],
    [0x0128, 3, unit],
  ];
  entries.forEach(([tag, type, value], index) => {
    const at = 10 + index * 12;
    view.setUint16(at, tag, true);
    view.setUint16(at + 2, type, true);
    view.setUint32(at + 4, 1, true);
    if (type === 3) view.setUint16(at + 8, value, true);
    else view.setUint32(at + 8, value, true);
  });
  view.setUint32(values, x, true);
  view.setUint32(values + 4, 1, true);
  view.setUint32(values + 8, y, true);
  view.setUint32(values + 12, 1, true);
  const payload = concatBytes([asciiBytes('Exif\0\0'), tiff]);
  return concatBytes([Uint8Array.of(0xff, 0xe1), u16be(payload.length + 2), payload]);
}

describe('reading JPEG headers', () => {
  it.each(ORIENTATIONS)('orientation-%i.jpg: stored size and orientation', (orientation) => {
    const info = readJpegInfo(readFixture(FIXTURES.orientation(orientation)));
    const swapped = orientation >= 5;
    expect(info).toMatchObject({
      width: swapped ? PATTERN_SIZE.height : PATTERN_SIZE.width,
      height: swapped ? PATTERN_SIZE.width : PATTERN_SIZE.height,
      components: 3,
      progressive: false,
      orientation,
    });
  });

  it('reads components, progressive scans and density', () => {
    expect(readJpegInfo(readFixture(FIXTURES.cmyk))?.components).toBe(4);
    expect(readJpegInfo(readFixture(FIXTURES.grayscale))?.components).toBe(1);
    expect(readJpegInfo(readFixture(FIXTURES.progressive))).toMatchObject({
      ...PHOTO_SIZE,
      progressive: true,
    });
    expect(readJpegInfo(readFixture(FIXTURES.density))?.density).toEqual({ x: 300, y: 300 });
    expect(readJpegInfo(readFixture(FIXTURES.photo))?.hasMetadata).toBe(true);
  });

  it('reads the sample precision and whether the coding is Huffman DCT', () => {
    const photo = readFixture(FIXTURES.photo);
    expect(readJpegInfo(photo)).toMatchObject({ precision: 8, huffmanDct: true });
    expect(readJpegInfo(readFixture(FIXTURES.progressive))?.huffmanDct).toBe(true);
    // Arithmetic-coded (SOF9) and lossless (SOF3) frames, one of them with 12-bit samples.
    expect(readJpegInfo(withFrame(photo, 0xc9, 12))).toMatchObject({
      precision: 12,
      huffmanDct: false,
    });
    expect(readJpegInfo(withFrame(photo, 0xc3, 8))?.huffmanDct).toBe(false);
  });

  it('reads the Exif resolution first, in inches or centimetres, then JFIF', () => {
    const base = setJpegDensity(readFixture(FIXTURES.tinyJpeg), 96) ?? new Uint8Array();
    expect(readJpegInfo(withSegments(base, [exifResolution(150, 150, 2)], false))?.density).toEqual(
      {
        x: 150,
        y: 150,
      },
    );
    expect(readJpegInfo(withSegments(base, [exifResolution(72, 72, 1)], false))?.density).toEqual({
      x: 96,
      y: 96,
    });
    expect(readJpegInfo(withSegments(base, [exifResolution(150, 150, 2)], true))?.density).toEqual({
      x: 150,
      y: 150,
    });
    expect(readJpegInfo(withSegments(base, [exifResolution(118, 118, 3)], true))?.density).toEqual({
      x: 300,
      y: 300,
    });
    expect(readJpegInfo(withSegments(base, [exifResolution(72, 72, 1)], true))?.density).toBeNull();
  });

  it('finds the end of the image after every scan of a progressive file', () => {
    const progressive = readFixture(FIXTURES.progressive);
    expect(parseJpeg(progressive)?.end).toBe(progressive.length);
    const withTrailer = concatBytes([progressive, new Uint8Array(1000).fill(7)]);
    expect(parseJpeg(withTrailer)?.end).toBe(progressive.length);
  });

  it('rejects data that is not a complete JPEG header', () => {
    expect(parseJpeg(readFixture(FIXTURES.truncated))).toBeNull();
    expect(parseJpeg(readFixture(FIXTURES.transparent))).toBeNull();
    expect(parseJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9))).toBeNull();
    expect(parseJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01))).toBeNull();
    expect(parseJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x00))).toBeNull();
    expect(readJpegInfo(Uint8Array.of(0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9))).toBeNull();
  });

  it('tolerates stray bytes between segments, as decoders do', () => {
    const tiny = readFixture(FIXTURES.tinyJpeg);
    const layout = parseJpeg(tiny);
    if (layout === null) throw new Error('fixture');
    const noisy = concatBytes([tiny.subarray(0, 2), Uint8Array.of(0x00, 0x13), tiny.subarray(2)]);
    expect(readJpegInfo(noisy)).toMatchObject({ width: 1, height: 1 });
  });
});

describe('removing metadata', () => {
  it('drops Exif with GPS, XMP and trailing data but keeps the colour profile and every pixel', async () => {
    const photo = readFixture(FIXTURES.photo);
    const withTrailer = concatBytes([photo, asciiBytes('motion-photo video bytes')]);
    const stripped = stripJpegMetadata(withTrailer);
    if (stripped === null) throw new Error('strip failed');
    expect(contains(stripped, 'Exif\0\0')).toBe(false);
    expect(contains(stripped, 'FixtureCam')).toBe(false);
    expect(contains(stripped, 'http://ns.adobe.com/xap/1.0/')).toBe(false);
    expect(contains(stripped, 'motion-photo')).toBe(false);
    expect(readJpegInfo(stripped)?.hasMetadata).toBe(false);
    const metadata = await sharpMetadata(stripped);
    expect(metadata.exif).toBeUndefined();
    expect(metadata.icc?.length).toBeGreaterThan(0);
    expect(await decodeWithSharp(stripped)).toEqual(await decodeWithSharp(photo));
  });

  it('keeps the Adobe colour transform of CMYK files', () => {
    const cmyk = readFixture(FIXTURES.cmyk);
    expect(markers(stripJpegMetadata(cmyk) ?? new Uint8Array())).toContain(0xee);
    expect(stripJpegMetadata(readFixture(FIXTURES.random))).toBeNull();
  });
});

describe('writing the density', () => {
  it('round-trips every density a JFIF header can hold', () => {
    const base = readFixture(FIXTURES.tinyJpeg);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: MAX_JFIF_DENSITY }), (dpi) => {
        const written = setJpegDensity(base, dpi);
        return written !== null && readJpegInfo(written)?.density?.x === dpi;
      }),
    );
  });

  it('is what libvips reads, adds a JFIF header when missing and leaves pixels alone', async () => {
    // libvips writes no JFIF header and reads Exif first, so the Exif header goes first.
    const photo = stripJpegMetadata(readFixture(FIXTURES.photo)) ?? new Uint8Array();
    expect(markers(photo)).not.toContain(0xe0);
    const written = setJpegDensity(photo, 300);
    if (written === null) throw new Error('density failed');
    expect((await sharpMetadata(written)).density).toBe(300);
    expect(await decodeWithSharp(written)).toEqual(await decodeWithSharp(photo));
    expect(markers(written)[0]).toBe(0xe0);
    const replaced = setJpegDensity(written, 200) ?? new Uint8Array();
    expect(markers(replaced).filter((marker) => marker === 0xe0)).toHaveLength(1);
    expect((await sharpMetadata(replaced)).density).toBe(200);
  });

  it('refuses densities outside the JFIF range and non-JPEG data', () => {
    const tiny = readFixture(FIXTURES.tinyJpeg);
    expect(setJpegDensity(tiny, 0)).toBeNull();
    expect(setJpegDensity(tiny, MAX_JFIF_DENSITY + 1)).toBeNull();
    expect(setJpegDensity(tiny, 72.5)).toBeNull();
    expect(setJpegDensity(readFixture(FIXTURES.transparent), 300)).toBeNull();
  });
});

describe('padding to a minimum size', () => {
  it('adds exactly the requested bytes without changing the image', async () => {
    const tiny = readFixture(FIXTURES.tinyJpeg);
    const pixels = await decodeWithSharp(tiny);
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: MIN_PADDING, max: 200_000 }), async (extra) => {
        const padded = padJpeg(tiny, extra);
        if (padded?.length !== tiny.length + extra) return false;
        const decoded = await decodeWithSharp(padded);
        return decoded.data.every((value, index) => value === pixels.data[index]);
      }),
      { numRuns: 30 },
    );
    // Sizes around the segment limit, where a remainder could be too small for a segment.
    for (const extra of [65_537, 65_538, 65_539, 65_540, 65_541, 131_074, 131_075]) {
      expect(padJpeg(tiny, extra)?.length).toBe(tiny.length + extra);
    }
  });

  it('refuses amounts too small for a comment segment', () => {
    const tiny = readFixture(FIXTURES.tinyJpeg);
    expect(padJpeg(tiny, 3)).toBeNull();
    expect(padJpeg(tiny, 10.5)).toBeNull();
    expect(padJpeg(readFixture(FIXTURES.random), 100)).toBeNull();
  });
});

describe('writing an orientation', () => {
  it('replaces any Exif header with one that holds the orientation', async () => {
    const tagged = setJpegOrientation(readFixture(FIXTURES.photo), 6);
    if (tagged === null) throw new Error('orientation failed');
    expect(readJpegInfo(tagged)?.orientation).toBe(6);
    expect((await sharpMetadata(tagged)).orientation).toBe(6);
    expect(contains(tagged, 'FixtureCam')).toBe(false);
    const exif = parseJpeg(tagged)?.segments.filter(
      (segment) => ascii(segment.payload, 0, 4) === 'Exif',
    );
    expect(exif).toHaveLength(1);
    // Other headers (XMP here) are left as they were.
    expect(contains(tagged, 'http://ns.adobe.com/xap/1.0/')).toBe(true);
    const withJfif = setJpegDensity(readFixture(FIXTURES.tinyJpeg), 72) ?? new Uint8Array();
    expect(markers(setJpegOrientation(withJfif, 3) ?? new Uint8Array()).slice(0, 2)).toEqual([
      0xe0, 0xe1,
    ]);
    expect(setJpegOrientation(readFixture(FIXTURES.random), 6)).toBeNull();
  });
});
