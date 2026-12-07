import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { placement, type Rect } from './geometry';
import {
  cleanInk,
  INK_SOFTNESS,
  inkAmount,
  inkBounds,
  inkColor,
  inkShare,
  luminance,
  MAX_INK_LUMINANCE,
  otsu,
  signatureLayout,
} from './ink';
import { MAX_OUTPUT_SIDE } from './plan';

/** RGBA bytes from opaque RGB triples. */
function rgba(...pixels: (readonly [number, number, number, number?])[]): Uint8ClampedArray {
  return Uint8ClampedArray.from(pixels.flatMap(([r, g, b, a]) => [r, g, b, a ?? 255]));
}

/** A grey picture of `size` with ink (level 30) where `isInk` says, paper (level 230) elsewhere. */
function picture(
  width: number,
  height: number,
  isInk: (x: number, y: number) => boolean,
): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) gray[y * width + x] = isInk(x, y) ? 30 : 230;
  }
  return gray;
}

describe('luminance', () => {
  it('weights the channels as Rec. 601 and composites transparency on white', () => {
    expect([
      ...luminance(rgba([255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255], [0, 0, 0])),
    ]).toEqual([76, 150, 29, 255, 0]);
    // Fully transparent ink is paper; half-transparent black is mid grey.
    expect([...luminance(rgba([0, 0, 0, 0], [0, 0, 0, 128]))]).toEqual([255, 127]);
  });
});

describe('Otsu threshold', () => {
  it('separates two grey levels in the middle of the gap, with their difference as contrast', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 254 }),
        fc.integer({ min: 1, max: 255 }),
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 50 }),
        (low, gap, darkCount, lightCount) => {
          const high = Math.min(255, low + gap);
          const gray = Uint8Array.from([
            ...Array<number>(darkCount).fill(low),
            ...Array<number>(lightCount).fill(high),
          ]);
          // Levels low … high − 1 all separate the two; the middle one is chosen.
          expect(otsu(gray)).toEqual({
            threshold: Math.floor((low + high - 1) / 2),
            contrast: high - low,
          });
        },
      ),
    );
  });

  it('puts the threshold between noisy paper and ink', () => {
    const gray = Uint8Array.from({ length: 1000 }, (_, index) =>
      index % 10 === 0 ? 40 + (index % 7) : 225 + (index % 13),
    );
    const { threshold, contrast } = otsu(gray);
    // Ink reaches 46 and paper starts at 225: the middle of the gap.
    expect(threshold).toBe(135);
    expect(contrast).toBeGreaterThan(170);
    // So clean ink is solid and clean paper is white.
    expect(inkAmount(46, threshold)).toBe(1);
    expect(inkAmount(225, threshold)).toBe(0);
  });

  it('reports no contrast for a single grey level', () => {
    expect(otsu(new Uint8Array(64).fill(200))).toEqual({ threshold: 127, contrast: 0 });
    expect(otsu(new Uint8Array(0))).toEqual({ threshold: 127, contrast: 0 });
  });
});

describe('ink amount', () => {
  it('fades from ink to paper over the soft edge around the threshold', () => {
    expect(inkAmount(100, 100)).toBe(0.5);
    expect(inkAmount(100 - INK_SOFTNESS, 100)).toBe(1);
    expect(inkAmount(0, 100)).toBe(1);
    expect(inkAmount(100 + INK_SOFTNESS, 100)).toBe(0);
    expect(inkAmount(255, 100)).toBe(0);
  });

  it('never grows as the grey gets lighter', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 254 }),
        fc.integer({ min: 0, max: 254 }),
        fc.integer({ min: 0, max: 255 }),
        (threshold, darker, extra) => {
          const lighter = Math.min(255, darker + extra);
          const amount = inkAmount(darker, threshold);
          expect(amount).toBeGreaterThanOrEqual(inkAmount(lighter, threshold));
          expect(amount).toBeGreaterThanOrEqual(0);
          expect(amount).toBeLessThanOrEqual(1);
        },
      ),
    );
  });
});

describe('ink colour', () => {
  it('averages the clearly dark pixels and keeps a dark colour as it is', () => {
    const pixels = rgba([20, 30, 110], [36, 46, 114], [235, 232, 224]);
    expect(inkColor(pixels, luminance(pixels), 120)).toEqual([28, 38, 112]);
  });

  it('darkens light ink to the maximum ink luminance, keeping its hue', () => {
    const pixels = rgba([60, 90, 200], [240, 240, 240]);
    const color = inkColor(pixels, luminance(pixels), 150);
    const light = 0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2];
    expect(light).toBeLessThanOrEqual(MAX_INK_LUMINANCE + 1);
    expect(light).toBeGreaterThan(MAX_INK_LUMINANCE - 2);
    // Same proportions: blue stays the strongest channel and red the weakest.
    expect(color[2]).toBeGreaterThan(color[1]);
    expect(color[1]).toBeGreaterThan(color[0]);
    expect(color[0] / color[2]).toBeCloseTo(60 / 200, 1);
  });

  it('is black when no pixel is clearly ink', () => {
    const pixels = rgba([240, 240, 240], [250, 250, 250]);
    expect(inkColor(pixels, luminance(pixels), 100)).toEqual([0, 0, 0]);
  });
});

describe('clean ink', () => {
  it('makes paper pure white, ink solid and everything opaque', () => {
    const color = [28, 38, 112] as const;
    const cleaned = cleanInk(Uint8Array.from([235, 20, 100]), 100, color);
    expect([...cleaned]).toEqual([
      ...[255, 255, 255, 255],
      ...[28, 38, 112, 255],
      // At the threshold: halfway between paper and ink (141.5, 146.5, 183.5 round half to even).
      ...[142, 146, 184, 255],
    ]);
  });
});

describe('ink bounds', () => {
  it('finds the ink and ignores isolated specks', () => {
    const size = { width: 40, height: 30 };
    const gray = picture(size.width, size.height, (x, y) => {
      const stroke = x >= 10 && x <= 29 && y >= 12 && y <= 15;
      const speck = (x === 2 && y === 2) || (x >= 36 && x <= 37 && y === 27);
      return stroke || speck;
    });
    expect(inkBounds(gray, size, 128)).toEqual({ x: 10, y: 12, width: 20, height: 4 });
  });

  it('keeps a dot of ink that has neighbours, such as the dot of an i', () => {
    const size = { width: 20, height: 20 };
    const gray = picture(size.width, size.height, (x, y) => x >= 4 && x <= 5 && y >= 7 && y <= 8);
    expect(inkBounds(gray, size, 128)).toEqual({ x: 4, y: 7, width: 2, height: 2 });
  });

  it('finds nothing on blank paper', () => {
    const size = { width: 16, height: 8 };
    expect(
      inkBounds(
        picture(size.width, size.height, () => false),
        size,
        128,
      ),
    ).toBeNull();
  });
});

describe('ink share', () => {
  it('is the share of pixels at or below the threshold', () => {
    expect(inkShare(Uint8Array.from([10, 100, 101, 250]), 100)).toBe(0.5);
    expect(inkShare(new Uint8Array(0), 100)).toBe(0);
  });
});

describe('signature layout', () => {
  const BOUNDS: Rect = { x: 80, y: 60, width: 440, height: 120 };

  it('keeps the ink pixels and adds the padding when no size is given', () => {
    expect(signatureLayout(BOUNDS, null, null, 10)).toEqual({
      region: { x: 70, y: 50, width: 460, height: 140 },
      size: { width: 460, height: 140 },
      scale: 1,
    });
  });

  it('fits the ink to the given side inside the padding and derives the other side', () => {
    // 200 px wide: the ink is 180 px wide, so 440 → 180 and 120 → 49.1, plus the padding.
    const wide = signatureLayout(BOUNDS, 200, null, 10);
    expect(wide).toMatchObject({ size: { width: 200, height: 69 } });
    expect(wide?.scale).toBeCloseTo(180 / 440, 10);
    // 70 px high: the ink is 60 px high, so 120 → 60 and 440 → 220, plus the padding.
    const tall = signatureLayout(BOUNDS, null, 70, 5);
    expect(tall).toMatchObject({ size: { width: 230, height: 70 } });
    expect(tall?.scale).toBeCloseTo(60 / 120, 10);
  });

  it('contains the ink in a fixed size and centres it', () => {
    const layout = signatureLayout(BOUNDS, 140, 60, 10);
    // Limited by the width: 120 / 440.
    expect(layout?.scale).toBeCloseTo(120 / 440, 10);
    expect(layout?.size).toEqual({ width: 140, height: 60 });
  });

  it('refuses padding that leaves no room for the ink, and sizes past the output limit', () => {
    expect(signatureLayout(BOUNDS, 20, null, 10)).toBeNull();
    expect(signatureLayout(BOUNDS, 140, 20, 10)).toBeNull();
    const thin = { x: 0, y: 0, width: 2, height: 400 };
    expect(signatureLayout(thin, 600, null, 0)).toBeNull();
    expect(signatureLayout(thin, 600, MAX_OUTPUT_SIDE, 0)).not.toBeNull();
  });

  it('leaves at least the padding on every side and never cuts the ink', () => {
    const boundsArbitrary = fc.record({
      x: fc.integer({ min: -50, max: 500 }),
      y: fc.integer({ min: -50, max: 500 }),
      width: fc.integer({ min: 1, max: 2000 }),
      height: fc.integer({ min: 1, max: 2000 }),
    });
    const side = fc.option(fc.integer({ min: 1, max: 3000 }), { nil: null });
    fc.assert(
      fc.property(
        boundsArbitrary,
        side,
        side,
        fc.integer({ min: 0, max: 200 }),
        (bounds, width, height, padding) => {
          const layout = signatureLayout(bounds, width, height, padding);
          if (layout === null) return;
          if (width !== null) expect(layout.size.width).toBe(width);
          if (height !== null) expect(layout.size.height).toBe(height);
          // Where the region, and the ink inside it, land in the output (as render.ts draws it).
          const regionSize = { width: layout.region.width, height: layout.region.height };
          const { target } = placement(regionSize, layout.size, 'contain');
          const scaleX = target.width / layout.region.width;
          const scaleY = target.height / layout.region.height;
          const left = target.x + (bounds.x - layout.region.x) * scaleX;
          const top = target.y + (bounds.y - layout.region.y) * scaleY;
          const right = left + bounds.width * scaleX;
          const bottom = top + bounds.height * scaleY;
          // One pixel of tolerance: placement rounds the drawn size and floors the offset.
          expect(left).toBeGreaterThanOrEqual(padding - 1);
          expect(top).toBeGreaterThanOrEqual(padding - 1);
          expect(layout.size.width - right).toBeGreaterThanOrEqual(padding - 1);
          expect(layout.size.height - bottom).toBeGreaterThanOrEqual(padding - 1);
        },
      ),
    );
  });
});
