import { MIB } from '@formtools/shared/constants';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import {
  ascii,
  asciiBytes,
  concatBytes,
  crc32,
  dataView,
  hasPrefix,
  indexOfBytes,
  ownBuffer,
  u16be,
  u32be,
} from './bytes';
import { detectFileKind, IMAGE_KINDS, type FileKind } from './detect';
import { checkImageInput, checkPdfInput } from './input';
import { targetUnreachable } from './target';

describe('bytes', () => {
  it('reads Latin-1 text and refuses ranges outside the data', () => {
    const bytes = asciiBytes('JFIF\0');
    expect(ascii(bytes, 0, 4)).toBe('JFIF');
    expect(ascii(bytes, 3, 5)).toBe('');
    expect(ascii(bytes, -1, 2)).toBe('');
    expect(ascii(bytes, 0, -1)).toBe('');
  });

  it('finds prefixes and byte sequences within bounds', () => {
    const bytes = Uint8Array.of(1, 2, 3, 4, 2, 3);
    expect(hasPrefix(bytes, [1, 2])).toBe(true);
    expect(hasPrefix(bytes, [2, 3], 1)).toBe(true);
    expect(hasPrefix(bytes, [3, 4, 2, 3, 9], 2)).toBe(false);
    expect(hasPrefix(bytes, [1], -1)).toBe(false);
    expect(indexOfBytes(bytes, Uint8Array.of(2, 3))).toBe(1);
    expect(indexOfBytes(bytes, Uint8Array.of(2, 3), 2)).toBe(4);
    expect(indexOfBytes(bytes, Uint8Array.of(2, 3), 2, 5)).toBe(-1);
    expect(indexOfBytes(bytes, Uint8Array.of(2, 9))).toBe(-1);
  });

  it('joins byte arrays and writes big-endian integers', () => {
    expect([...concatBytes([u16be(0x1234), u32be(0x89abcdef)])]).toEqual([
      0x12, 0x34, 0x89, 0xab, 0xcd, 0xef,
    ]);
    expect(dataView(u32be(0xdeadbeef)).getUint32(0)).toBe(0xdeadbeef);
  });

  it('computes the CRC-32 check value of ISO 3309', () => {
    expect(crc32(asciiBytes('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('copies a view into a buffer of exactly its length', () => {
    const source = Uint8Array.of(9, 8, 7, 6);
    const view = source.subarray(1, 3);
    const copy = ownBuffer(view);
    expect(copy.byteLength).toBe(2);
    expect([...new Uint8Array(copy)]).toEqual([8, 7]);
  });
});

describe('detectFileKind', () => {
  const expectations: [string, FileKind | null][] = [
    [FIXTURES.photo, 'jpeg'],
    [FIXTURES.cmyk, 'jpeg'],
    [FIXTURES.transparent, 'png'],
    [FIXTURES.webpLossy, 'webp'],
    [FIXTURES.webpLossless, 'webp'],
    [FIXTURES.gif, 'gif'],
    [FIXTURES.bmp, 'bmp'],
    [FIXTURES.heic, 'heic'],
    [FIXTURES.avif, 'avif'],
    [FIXTURES.pdfMultipage, 'pdf'],
    [FIXTURES.pdfEncrypted, 'pdf'],
    [FIXTURES.random, null],
    [FIXTURES.empty, null],
  ];
  it.each(expectations)('%s is %s', (name, kind) => {
    expect(detectFileKind(readFixture(name))).toBe(kind);
  });

  function ftyp(major: string, ...compatible: string[]): Uint8Array {
    const brands = asciiBytes(`ftyp${major}\0\0\0\0${compatible.join('')}`);
    return concatBytes([u32be(brands.length + 4), brands]);
  }

  it('tells AVIF from HEIC by the ISO-BMFF brands and ignores other ISO-BMFF files', () => {
    expect(detectFileKind(ftyp('avis'))).toBe('avif');
    expect(detectFileKind(ftyp('mif1', 'miaf', 'avif'))).toBe('avif');
    expect(detectFileKind(ftyp('hevc'))).toBe('heic');
    expect(detectFileKind(ftyp('mif1', 'heic'))).toBe('heic');
    expect(detectFileKind(ftyp('mif1'))).toBe('heic');
    expect(detectFileKind(ftyp('isom', 'mif1', 'avif'))).toBe('avif');
    expect(detectFileKind(ftyp('isom', 'iso2', 'mp41'))).toBeNull();
    expect(detectFileKind(ftyp('qt  '))).toBeNull();
  });

  it('finds a PDF header within the first 1024 bytes only', () => {
    const header = asciiBytes('%PDF-1.7\n');
    expect(detectFileKind(concatBytes([new Uint8Array(500).fill(0x20), header]))).toBe('pdf');
    expect(detectFileKind(concatBytes([new Uint8Array(1100).fill(0x20), header]))).toBeNull();
  });

  it('needs a complete bitmap header and accepts both GIF versions', () => {
    expect(detectFileKind(asciiBytes('BM'))).toBeNull();
    expect(detectFileKind(asciiBytes('GIF87a........'))).toBe('gif');
  });
});

describe('input checks', () => {
  it('reports empty files, files over the limit and the formats each tool accepts', () => {
    expect(checkImageInput(new Uint8Array(0), MIB, IMAGE_KINDS)).toMatchObject({
      ok: false,
      error: { code: 'FILE_EMPTY' },
    });
    const big = new Uint8Array(MIB + 1);
    expect(checkImageInput(big, MIB, IMAGE_KINDS)).toMatchObject({
      ok: false,
      error: { code: 'FILE_TOO_LARGE', details: { sizeMb: 1.1, maxMb: 1 } },
    });
    expect(checkPdfInput(big, MIB)).toMatchObject({ ok: false, error: { code: 'FILE_TOO_LARGE' } });
    expect(checkImageInput(readFixture(FIXTURES.pdfSingle), 30 * MIB, IMAGE_KINDS)).toMatchObject({
      ok: false,
      error: {
        code: 'FILE_TYPE_UNSUPPORTED',
        details: { accepted: 'JPG, PNG, WebP, GIF, BMP, HEIC, AVIF' },
      },
    });
    expect(checkPdfInput(readFixture(FIXTURES.photo), 30 * MIB)).toMatchObject({
      ok: false,
      error: { code: 'FILE_TYPE_UNSUPPORTED', details: { accepted: 'PDF' } },
    });
    expect(checkImageInput(readFixture(FIXTURES.random), MIB, IMAGE_KINDS)).toMatchObject({
      ok: false,
    });
  });

  it('names only the formats of the tool, whatever the file was', () => {
    for (const name of [FIXTURES.pdfSingle, FIXTURES.webpLossy, FIXTURES.random]) {
      expect(checkImageInput(readFixture(name), 30 * MIB, ['jpeg', 'png'])).toMatchObject({
        ok: false,
        error: { code: 'FILE_TYPE_UNSUPPORTED', details: { accepted: 'JPG, PNG' } },
      });
    }
    expect(checkImageInput(readFixture(FIXTURES.pngDensity), MIB, ['jpeg', 'png'])).toEqual({
      ok: true,
      value: 'png',
    });
  });

  it('accepts files at the limit and returns the detected kind', () => {
    const photo = readFixture(FIXTURES.photo);
    expect(checkImageInput(photo, photo.length, IMAGE_KINDS)).toEqual({ ok: true, value: 'jpeg' });
    expect(checkPdfInput(readFixture(FIXTURES.pdfSingle), MIB)).toEqual({ ok: true, value: 'pdf' });
  });

  it('never reports a size that rounds down to the limit', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 1000 }),
        (limitMb, over) => {
          const result = checkImageInput(
            new Uint8Array(limitMb * MIB + over),
            limitMb * MIB,
            IMAGE_KINDS,
          );
          if (result.ok) return false;
          const details = result.error.details ?? {};
          return Number(details.sizeMb) > Number(details.maxMb);
        },
      ),
      { numRuns: 25 },
    );
  });
});

describe('unreachable size limits', () => {
  it('names the limit and the smallest size, rounded up in the same KB', () => {
    expect(targetUnreachable('PDF_TARGET_UNREACHABLE', 50_000, 50_001)).toMatchObject({
      code: 'PDF_TARGET_UNREACHABLE',
      details: { targetKb: 50, smallestKb: 50.1 },
    });
    expect(targetUnreachable('TARGET_SIZE_UNREACHABLE', 20_480, 61_200).details).toEqual({
      targetKb: 20.48,
      smallestKb: 61.2,
    });
  });
});
