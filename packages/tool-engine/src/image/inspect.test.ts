import { describe, expect, it } from 'vitest';
import { asciiBytes, concatBytes, u32be } from '../core/bytes';
import { FIXTURES, HEIC_DISPLAYED, PATTERN_SIZE, PHOTO_SIZE } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { readBmpInfo, readGifInfo, readHeifInfo, readWebpInfo } from './headers';
import { inspectImage, type ImageInfo } from './inspect';

function inspect(name: string): ImageInfo {
  const result = inspectImage(readFixture(name));
  if (!result.ok) throw new Error(`${name}: ${result.error.code}`);
  return result.value;
}

describe('header readers', () => {
  it('read WebP in its three layouts', () => {
    expect(readWebpInfo(readFixture(FIXTURES.webpLossy))).toMatchObject({
      ...PATTERN_SIZE,
      hasAlpha: false,
    });
    expect(readWebpInfo(readFixture(FIXTURES.webpLossless))).toMatchObject({
      ...PATTERN_SIZE,
      hasAlpha: false,
    });
    expect(readWebpInfo(readFixture(FIXTURES.webpAlpha))).toMatchObject({
      ...PATTERN_SIZE,
      hasAlpha: true,
      animated: false,
    });
  });

  it('read GIF, BMP and HEIF/AVIF sizes', () => {
    expect(readGifInfo(readFixture(FIXTURES.gif))).toMatchObject(PATTERN_SIZE);
    expect(readBmpInfo(readFixture(FIXTURES.bmp))).toMatchObject({
      ...PATTERN_SIZE,
      hasAlpha: false,
      density: { x: 96, y: 96 },
    });
    expect(readHeifInfo(readFixture(FIXTURES.heic))).toMatchObject(HEIC_DISPLAYED);
    expect(readHeifInfo(readFixture(FIXTURES.avif))).toMatchObject(PATTERN_SIZE);
  });

  it('return null for malformed headers', () => {
    const webp = readFixture(FIXTURES.webpLossy);
    expect(readWebpInfo(webp.subarray(0, 24))).toBeNull();
    const badStart = new Uint8Array(webp);
    badStart[23] = 0;
    expect(readWebpInfo(badStart)).toBeNull();
    const lossless = new Uint8Array(readFixture(FIXTURES.webpLossless));
    lossless[20] = 0;
    expect(readWebpInfo(lossless)).toBeNull();
    const unknown = new Uint8Array(webp);
    unknown.set(asciiBytes('ALPH'), 12);
    expect(readWebpInfo(unknown)).toBeNull();
    const smallHeader = new Uint8Array(readFixture(FIXTURES.bmp));
    new DataView(smallHeader.buffer).setUint32(14, 20, true);
    expect(readBmpInfo(smallHeader)).toBeNull();
    expect(readGifInfo(asciiBytes('GIF89a'))).toBeNull();
    expect(readHeifInfo(readFixture(FIXTURES.heic).subarray(0, 30))).toBeNull();
  });

  it('read the old BMP core header and 64-bit or open-ended ISO-BMFF boxes', () => {
    const core = new Uint8Array(26);
    const view = new DataView(core.buffer);
    core.set(asciiBytes('BM'));
    view.setUint32(14, 12, true);
    view.setUint16(18, 640, true);
    view.setUint16(20, 480, true);
    expect(readBmpInfo(core)).toMatchObject({ width: 640, height: 480, density: null });

    const extent = concatBytes([new Uint8Array(4), u32be(320), u32be(240)]);
    const ispe = concatBytes([u32be(20), asciiBytes('ispe'), extent]);
    const ipco = concatBytes([u32be(8 + ispe.length), asciiBytes('ipco'), ispe]);
    const iprp = concatBytes([u32be(8 + ipco.length), asciiBytes('iprp'), ipco]);
    // A 64-bit `meta` size, then a final box that runs to the end of the file (size 0).
    const metaBody = concatBytes([new Uint8Array(4), iprp]);
    const largeSize = new Uint8Array(8);
    new DataView(largeSize.buffer).setBigUint64(0, BigInt(16 + metaBody.length));
    const meta = concatBytes([u32be(1), asciiBytes('meta'), largeSize, metaBody]);
    const ftyp = concatBytes([u32be(16), asciiBytes('ftypheic'), new Uint8Array(4)]);
    const open = concatBytes([u32be(0), asciiBytes('mdat'), new Uint8Array(10)]);
    expect(readHeifInfo(concatBytes([ftyp, meta, open]))).toMatchObject({
      width: 320,
      height: 240,
    });
  });
});

describe('inspectImage', () => {
  it('reports the displayed size of a turned JPEG and what its header says', () => {
    expect(inspect(FIXTURES.orientation(6))).toMatchObject({
      kind: 'jpeg',
      mime: 'image/jpeg',
      ...PATTERN_SIZE,
      orientation: 6,
      hasAlpha: false,
      colorModel: 'color',
    });
    expect(inspect(FIXTURES.cmyk).colorModel).toBe('cmyk');
    expect(inspect(FIXTURES.grayscale).colorModel).toBe('grayscale');
    expect(inspect(FIXTURES.progressive)).toMatchObject({ ...PHOTO_SIZE, progressive: true });
    expect(inspect(FIXTURES.photo)).toMatchObject({
      hasMetadata: true,
      bytes: readFixture(FIXTURES.photo).length,
    });
  });

  it('describes PNG, WebP, GIF, BMP, HEIC and AVIF files', () => {
    expect(inspect(FIXTURES.transparent)).toMatchObject({
      kind: 'png',
      hasAlpha: true,
      colorModel: 'color',
    });
    expect(inspect(FIXTURES.pngDensity).density).toEqual({ x: 300, y: 300 });
    expect(inspect(FIXTURES.webpAlpha)).toMatchObject({
      kind: 'webp',
      hasAlpha: true,
      colorModel: null,
    });
    expect(inspect(FIXTURES.gif)).toMatchObject({ kind: 'gif', mime: 'image/gif' });
    expect(inspect(FIXTURES.bmp)).toMatchObject({ kind: 'bmp', density: { x: 96, y: 96 } });
    expect(inspect(FIXTURES.heic)).toMatchObject({ kind: 'heic', ...HEIC_DISPLAYED });
    expect(inspect(FIXTURES.avif)).toMatchObject({ kind: 'avif', ...PATTERN_SIZE });
  });

  it('names palette and greyscale PNGs', () => {
    const palette = new Uint8Array(readFixture(FIXTURES.tinyPng));
    palette[25] = 3;
    expect(inspectImage(palette)).toMatchObject({ ok: true, value: { colorModel: 'palette' } });
    palette[25] = 0;
    expect(inspectImage(palette)).toMatchObject({ ok: true, value: { colorModel: 'grayscale' } });
  });

  it('refuses files that are not images and images with broken headers', () => {
    expect(inspectImage(readFixture(FIXTURES.pdfSingle))).toMatchObject({
      ok: false,
      error: { code: 'FILE_TYPE_UNSUPPORTED' },
    });
    expect(inspectImage(readFixture(FIXTURES.random))).toMatchObject({ ok: false });
    for (const broken of [
      readFixture(FIXTURES.truncated),
      readFixture(FIXTURES.transparent).subarray(0, 20),
      readFixture(FIXTURES.webpLossy).subarray(0, 20),
    ]) {
      expect(inspectImage(broken)).toMatchObject({ ok: false, error: { code: 'FILE_CORRUPT' } });
    }
  });
});
