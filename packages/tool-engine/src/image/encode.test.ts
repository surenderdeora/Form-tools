import { describe, expect, it } from 'vitest';
import { asciiBytes, indexOfBytes } from '../core/bytes';
import { FIXTURES, PATTERN_SIZE } from '../test-support/fixtures';
import { decodeWithSharp, readFixture, sharpMetadata } from '../test-support/node';
import { encodePngWithUpng, finishImage } from './encode';
import { readJpegInfo, setJpegDensity } from './jpeg';
import { readPngInfo } from './png';

function rgbaOf(raw: {
  data: Uint8Array;
  channels: number;
  width: number;
  height: number;
}): Uint8ClampedArray {
  const out = new Uint8ClampedArray(raw.width * raw.height * 4);
  for (let pixel = 0; pixel < raw.width * raw.height; pixel += 1) {
    for (let channel = 0; channel < 4; channel += 1) {
      out[pixel * 4 + channel] =
        channel < raw.channels ? (raw.data[pixel * raw.channels + channel] ?? 0) : 255;
    }
  }
  return out;
}

describe('finishing encoded files', () => {
  it('strips metadata and writes the density of JPEG files', () => {
    const finished = finishImage(readFixture(FIXTURES.photo), 'jpeg', 300);
    if (finished === null) throw new Error('finish failed');
    expect(readJpegInfo(finished)).toMatchObject({
      density: { x: 300, y: 300 },
      hasMetadata: false,
    });
    // A JFIF density survives; one stated only in Exif goes with the Exif header.
    const jfif = setJpegDensity(readFixture(FIXTURES.tinyJpeg), 150) ?? new Uint8Array();
    expect(readJpegInfo(finishImage(jfif, 'jpeg', null) ?? new Uint8Array())?.density).toEqual({
      x: 150,
      y: 150,
    });
    expect(
      readJpegInfo(finishImage(readFixture(FIXTURES.density), 'jpeg', null) ?? new Uint8Array())
        ?.density,
    ).toBeNull();
  });

  it('strips metadata and writes the density of PNG files', () => {
    const finished = finishImage(readFixture(FIXTURES.pngDensity), 'png', 200);
    expect(readPngInfo(finished ?? new Uint8Array())?.density).toEqual({ x: 200, y: 200 });
    expect(finishImage(readFixture(FIXTURES.transparent), 'png', null)).not.toBeNull();
  });

  it('returns WebP unchanged and refuses bytes of another format', () => {
    const webp = readFixture(FIXTURES.webpLossy);
    expect(finishImage(webp, 'webp', 300)).toBe(webp);
    expect(finishImage(webp, 'jpeg', 300)).toBeNull();
    expect(finishImage(webp, 'png', null)).toBeNull();
    expect(finishImage(readFixture(FIXTURES.transparent), 'webp', null)).toBeNull();
  });
});

describe('PNG with UPNG.js', () => {
  it('encodes losslessly and with a reduced palette', async () => {
    const pattern = await decodeWithSharp(readFixture(FIXTURES.transparent));
    const pixels = { data: rgbaOf(pattern), ...PATTERN_SIZE };
    const lossless = encodePngWithUpng(pixels, 0);
    expect(await decodeWithSharp(lossless)).toMatchObject({
      width: PATTERN_SIZE.width,
      height: PATTERN_SIZE.height,
    });
    expect((await decodeWithSharp(lossless)).data).toEqual(pattern.data);
    const twoColours = encodePngWithUpng(pixels, 2);
    const metadata = await sharpMetadata(twoColours);
    expect(metadata.isPalette).toBe(true);
    expect(indexOfBytes(twoColours, asciiBytes('PLTE'))).toBeGreaterThan(0);
  });

  it('makes smaller files with fewer colours on a noisy scan', async () => {
    // Part of the signature scan: ink strokes on paper with sensor noise.
    const region = { left: 60, top: 40, width: 240, height: 120 };
    const photo = await decodeWithSharp(readFixture(FIXTURES.signature), region);
    const pixels = { data: rgbaOf(photo), width: photo.width, height: photo.height };
    const lossless = encodePngWithUpng(pixels, 0);
    const sixteen = encodePngWithUpng(pixels, 16);
    expect(sixteen.length).toBeLessThan(lossless.length);
  });
});
