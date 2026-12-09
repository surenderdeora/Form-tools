import type { PresetSpec } from '@formtools/shared/schemas/presets';
import { describe, expect, it } from 'vitest';
import { FIXTURES, HEIC_DISPLAYED, PATTERN_SIZE } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { finishImage } from './encode';
import { checkImage, checkImageFile, NO_REQUIREMENTS, requirementsFromSpec } from './verdict';

const SPEC: PresetSpec = {
  kind: 'photo',
  formats: ['jpeg'],
  minKb: 20,
  maxKb: 50,
  widthPx: 200,
  heightPx: 230,
  widthMm: null,
  heightMm: null,
  dpi: null,
  background: 'white',
  notes: null,
};

describe('checking a finished file', () => {
  it('passes every check the file meets and says what each one found', () => {
    const finished = finishImage(readFixture(FIXTURES.orientation(1)), 'jpeg', 300);
    if (finished === null) throw new Error('finish failed');
    const verdict = checkImage(finished, {
      formats: ['jpeg'],
      range: { minBytes: 100, maxBytes: 50_000 },
      width: PATTERN_SIZE.width,
      height: PATTERN_SIZE.height,
      dpi: 300,
    });
    expect(verdict).toMatchObject({ ok: true, value: { ok: true, info: { kind: 'jpeg' } } });
    if (!verdict.ok) throw new Error(verdict.error.code);
    expect(verdict.value.checks.map((check) => check.kind)).toEqual([
      'format',
      'bytes',
      'width',
      'height',
      'dpi',
    ]);
    expect(verdict.value.checks.every((check) => check.ok)).toBe(true);
  });

  it('fails each check the file misses', () => {
    const bytes = readFixture(FIXTURES.orientation(6));
    const verdict = checkImage(bytes, {
      formats: ['png'],
      range: { minBytes: 0, maxBytes: 100 },
      // Displayed size counts: the file is stored 40 × 60 and shown 60 × 40.
      width: 40,
      height: 60,
      dpi: 300,
    });
    if (!verdict.ok) throw new Error(verdict.error.code);
    expect(verdict.value.ok).toBe(false);
    expect(verdict.value.checks).toEqual([
      { kind: 'format', ok: false, expected: ['png'], actual: 'jpeg' },
      { kind: 'bytes', ok: false, expected: { minBytes: 0, maxBytes: 100 }, actual: bytes.length },
      { kind: 'width', ok: false, expected: 40, actual: 60 },
      { kind: 'height', ok: false, expected: 60, actual: 40 },
      // libvips states 1 pixel per millimetre (25.4 dpi) in the Exif header it wrote.
      { kind: 'dpi', ok: false, expected: 300, actual: { x: 25, y: 25 } },
    ]);
    expect(checkImage(bytes, NO_REQUIREMENTS)).toMatchObject({
      ok: true,
      value: { ok: true, checks: [] },
    });
  });

  it('needs both densities to match and refuses files that are not images', () => {
    const png = readFixture(FIXTURES.pngDensity);
    expect(checkImage(png, { ...NO_REQUIREMENTS, dpi: 300 })).toMatchObject({
      value: { ok: true },
    });
    expect(checkImage(png, { ...NO_REQUIREMENTS, dpi: 200 })).toMatchObject({
      value: { ok: false },
    });
    // This JPEG has no JFIF or Exif header, so it states no density at all.
    const tiny = readFixture(FIXTURES.tinyJpeg);
    expect(checkImage(tiny, { ...NO_REQUIREMENTS, dpi: 72 })).toMatchObject({
      value: { ok: false, checks: [{ kind: 'dpi', actual: null }] },
    });
    expect(checkImage(readFixture(FIXTURES.pdfSingle), NO_REQUIREMENTS)).toMatchObject({
      ok: false,
      error: { code: 'FILE_TYPE_UNSUPPORTED' },
    });
  });
});

describe('checking a file people already have (the image size checker)', () => {
  it('reads every image format from its header, without decoding it', () => {
    const formats = [
      [FIXTURES.heic, 'heic'],
      [FIXTURES.avif, 'avif'],
      [FIXTURES.webpLossy, 'webp'],
      [FIXTURES.gif, 'gif'],
      [FIXTURES.bmp, 'bmp'],
      [FIXTURES.transparent, 'png'],
    ] as const;
    for (const [name, kind] of formats) {
      const verdict = checkImageFile(readFixture(name), { ...NO_REQUIREMENTS, formats: ['jpeg'] });
      expect(verdict, name).toMatchObject({
        ok: true,
        value: { ok: false, info: { kind }, checks: [{ kind: 'format', ok: false, actual: kind }] },
      });
    }
    expect(checkImageFile(readFixture(FIXTURES.heic), NO_REQUIREMENTS)).toMatchObject({
      value: { ok: true, info: HEIC_DISPLAYED },
    });
  });

  it('checks a minimum without a maximum', () => {
    const bytes = readFixture(FIXTURES.signature);
    const atLeast = (minBytes: number) =>
      checkImageFile(bytes, {
        ...NO_REQUIREMENTS,
        range: { minBytes, maxBytes: Number.POSITIVE_INFINITY },
      });
    expect(atLeast(bytes.length)).toMatchObject({ value: { ok: true } });
    expect(atLeast(bytes.length + 1)).toMatchObject({
      value: { ok: false, checks: [{ kind: 'bytes', ok: false, actual: bytes.length }] },
    });
  });

  it('refuses empty and oversized files, and files that are no image', () => {
    const photo = readFixture(FIXTURES.photo);
    expect(checkImageFile(readFixture(FIXTURES.empty), NO_REQUIREMENTS)).toMatchObject({
      error: { code: 'FILE_EMPTY' },
    });
    expect(checkImageFile(photo, NO_REQUIREMENTS, photo.length - 1)).toMatchObject({
      error: { code: 'FILE_TOO_LARGE' },
    });
    expect(checkImageFile(photo, NO_REQUIREMENTS, photo.length)).toMatchObject({ ok: true });
    for (const name of [FIXTURES.pdfSingle, FIXTURES.random]) {
      expect(checkImageFile(readFixture(name), NO_REQUIREMENTS), name).toMatchObject({
        error: { code: 'FILE_TYPE_UNSUPPORTED' },
      });
    }
    expect(checkImageFile(readFixture(FIXTURES.truncated), NO_REQUIREMENTS)).toMatchObject({
      error: { code: 'FILE_CORRUPT' },
    });
  });
});

describe('requirements from a preset spec', () => {
  it('turns KB limits into the byte range portals accept', () => {
    expect(requirementsFromSpec(SPEC)).toEqual({
      formats: ['jpeg'],
      range: { minBytes: 20 * 1024, maxBytes: 50 * 1000 },
      width: 200,
      height: 230,
      dpi: null,
    });
    expect(requirementsFromSpec({ ...SPEC, minKb: null }).range).toEqual({
      minBytes: 0,
      maxBytes: 50_000,
    });
    expect(requirementsFromSpec({ ...SPEC, maxKb: null }).range).toEqual({
      minBytes: 20 * 1024,
      maxBytes: Number.POSITIVE_INFINITY,
    });
    expect(requirementsFromSpec({ ...SPEC, minKb: null, maxKb: null }).range).toBeNull();
  });

  it('uses millimetres only with a DPI, and accepts no image when only PDF is allowed', () => {
    const passport = { ...SPEC, widthPx: null, heightPx: null, widthMm: 35, heightMm: 45 };
    expect(requirementsFromSpec({ ...passport, dpi: 300 })).toMatchObject({
      width: 413,
      height: 531,
      dpi: 300,
    });
    expect(requirementsFromSpec(passport)).toMatchObject({ width: null, height: null });
    expect(requirementsFromSpec({ ...SPEC, formats: ['pdf'] }).formats).toEqual([]);
    expect(requirementsFromSpec({ ...SPEC, formats: ['png', 'pdf', 'jpeg'] }).formats).toEqual([
      'png',
      'jpeg',
    ]);
  });
});
