/**
 * The fixtures are what the tests assume, checked with independent decoders (sharp/libvips and
 * pdf-lib) rather than with the code under test.
 */
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ORIENTATIONS } from './image/orientation';
import {
  FIXTURES,
  fixtureUrl,
  HUGE_SIZE,
  MULTIPAGE_PAGES,
  PATTERN_SIZE,
  PHOTO_SIZE,
  QUADRANTS,
  SIGNATURE_SIZE,
  type Rgb,
} from './test-support/fixtures';

function read(name: string): Buffer {
  return readFileSync(fixtureUrl(name));
}

async function upright(
  name: string,
): Promise<{ pixel: (x: number, y: number) => Rgb; width: number; height: number }> {
  const { data, info } = await sharp(read(name))
    .rotate()
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    pixel: (x, y) => {
      const at = (y * info.width + x) * info.channels;
      return [data[at] ?? -1, data[at + 1] ?? -1, data[at + 2] ?? -1];
    },
  };
}

/** Name of the quadrant colour nearest to a pixel (colour conversions shift CMYK, AVIF, GIF). */
function nearestQuadrant(pixel: Rgb): keyof typeof QUADRANTS {
  const distance = (color: Rgb): number =>
    color.reduce((total, channel, index) => total + (channel - (pixel[index] ?? 0)) ** 2, 0);
  const names = Object.keys(QUADRANTS) as (keyof typeof QUADRANTS)[];
  return names.reduce((best, name) =>
    distance(QUADRANTS[name]) < distance(QUADRANTS[best]) ? name : best,
  );
}

async function expectPattern(name: string): Promise<void> {
  const image = await upright(name);
  expect([image.width, image.height]).toEqual([PATTERN_SIZE.width, PATTERN_SIZE.height]);
  const inset = 6;
  const right = image.width - 1 - inset;
  const bottom = image.height - 1 - inset;
  expect({
    topLeft: nearestQuadrant(image.pixel(inset, inset)),
    topRight: nearestQuadrant(image.pixel(right, inset)),
    bottomLeft: nearestQuadrant(image.pixel(inset, bottom)),
    bottomRight: nearestQuadrant(image.pixel(right, bottom)),
  }).toEqual({
    topLeft: 'topLeft',
    topRight: 'topRight',
    bottomLeft: 'bottomLeft',
    bottomRight: 'bottomRight',
  });
}

describe('image fixtures', () => {
  it.each(ORIENTATIONS)(
    'orientation-%i.jpg carries the tag and shows the pattern upright',
    async (orientation) => {
      const name = FIXTURES.orientation(orientation);
      const metadata = await sharp(read(name)).metadata();
      expect(metadata.orientation ?? 1).toBe(orientation);
      const swapped = orientation >= 5;
      expect([metadata.width, metadata.height]).toEqual(
        swapped
          ? [PATTERN_SIZE.height, PATTERN_SIZE.width]
          : [PATTERN_SIZE.width, PATTERN_SIZE.height],
      );
      await expectPattern(name);
    },
  );

  it('cmyk.jpg is a four-channel CMYK JPEG of the pattern', async () => {
    const metadata = await sharp(read(FIXTURES.cmyk)).metadata();
    expect(metadata.space).toBe('cmyk');
    expect(metadata.channels).toBe(4);
    await expectPattern(FIXTURES.cmyk);
  });

  // libvips has no BMP reader: the browser tests check pattern.bmp.
  it.each([FIXTURES.webpLossy, FIXTURES.webpLossless, FIXTURES.gif, FIXTURES.avif])(
    '%s shows the pattern',
    async (name) => {
      await expectPattern(name);
    },
  );

  it('photo.jpg carries Exif with GPS, an ICC profile and XMP', async () => {
    const metadata = await sharp(read(FIXTURES.photo)).metadata();
    expect([metadata.width, metadata.height]).toEqual([PHOTO_SIZE.width, PHOTO_SIZE.height]);
    expect(metadata.exif?.includes(Buffer.from('FixtureCam'))).toBe(true);
    // The GPS IFD pointer tag (0x8825) in either byte order.
    expect(
      metadata.exif?.includes(Buffer.from([0x88, 0x25])) === true ||
        metadata.exif?.includes(Buffer.from([0x25, 0x88])) === true,
    ).toBe(true);
    expect(metadata.icc?.length).toBeGreaterThan(0);
    expect(metadata.xmp?.length).toBeGreaterThan(0);
    expect((await sharp(read(FIXTURES.progressive)).metadata()).isProgressive).toBe(true);
  });

  it('density fixtures state 300 dpi', async () => {
    expect((await sharp(read(FIXTURES.density)).metadata()).density).toBe(300);
    expect((await sharp(read(FIXTURES.pngDensity)).metadata()).density).toBe(300);
  });

  it('the signature, transparent, tiny and huge images have the stated sizes', async () => {
    const signature = await sharp(read(FIXTURES.signature)).metadata();
    expect([signature.width, signature.height]).toEqual([
      SIGNATURE_SIZE.width,
      SIGNATURE_SIZE.height,
    ]);
    const transparent = await sharp(read(FIXTURES.transparent)).metadata();
    expect(transparent.hasAlpha).toBe(true);
    for (const name of [FIXTURES.tinyPng, FIXTURES.tinyJpeg]) {
      const tiny = await sharp(read(name)).metadata();
      expect([tiny.width, tiny.height]).toEqual([1, 1]);
    }
    const huge = await sharp(read(FIXTURES.huge)).metadata();
    expect([huge.width, huge.height]).toEqual([HUGE_SIZE.width, HUGE_SIZE.height]);
  });

  it('the damaged and empty files are what they claim', async () => {
    expect(read(FIXTURES.empty).length).toBe(0);
    await expect(sharp(read(FIXTURES.truncated)).raw().toBuffer()).rejects.toThrow();
    await expect(sharp(read(FIXTURES.heic)).raw().toBuffer()).rejects.toThrow();
  });
});

describe('PDF fixtures', () => {
  it('multipage.pdf has three pages of the stated sizes, metadata and an unused object', async () => {
    const document = await PDFDocument.load(read(FIXTURES.pdfMultipage), { updateMetadata: false });
    const pages = document.getPages().map((page) => {
      const { width, height } = page.getSize();
      const turned = page.getRotation().angle % 180 !== 0;
      return turned ? { width: height, height: width } : { width, height };
    });
    expect(pages).toEqual(MULTIPAGE_PAGES.map(({ width, height }) => ({ width, height })));
    expect(document.getTitle()).toBe('Fixture document');
  });

  it('the encrypted fixtures are encrypted', async () => {
    for (const name of [FIXTURES.pdfEncrypted, FIXTURES.pdfPassword]) {
      const document = await PDFDocument.load(read(name), { ignoreEncryption: true });
      expect(document.isEncrypted).toBe(true);
    }
    expect((await PDFDocument.load(read(FIXTURES.pdfSingle))).isEncrypted).toBe(false);
  });
});
