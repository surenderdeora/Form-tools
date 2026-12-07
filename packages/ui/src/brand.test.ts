import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  adjustForContrast,
  brandStyleVariables,
  contrastRatio,
  CONTRAST,
  deriveBrandPalette,
  parseHex,
  SURFACES,
  toHex,
  type Rgb,
} from './brand';

const rgb = (hex: string): Rgb => {
  const parsed = parseHex(hex);
  if (parsed === null) throw new Error(`bad colour ${hex}`);
  return parsed;
};

describe('colour helpers', () => {
  it('parse and print #rrggbb', () => {
    expect(parseHex('#0F766E')).toEqual({ r: 15, g: 118, b: 110 });
    expect(parseHex(' #ffffff ')).toEqual({ r: 255, g: 255, b: 255 });
    for (const bad of ['0f766e', '#fff', '#12345g', '', 'red']) expect(parseHex(bad)).toBeNull();
    expect(toHex({ r: 15, g: 118, b: 110 })).toBe('#0f766e');
    expect(toHex({ r: -4, g: 300, b: 127.6 })).toBe('#00ff80');
  });

  it('compute WCAG contrast', () => {
    expect(contrastRatio(rgb('#000000'), rgb('#ffffff'))).toBeCloseTo(21, 5);
    expect(contrastRatio(rgb('#777777'), rgb('#ffffff'))).toBeCloseTo(4.48, 2);
    expect(contrastRatio(rgb('#ffffff'), rgb('#ffffff'))).toBe(1);
  });

  it('adjust a colour until it reaches the target contrast', () => {
    const white = rgb('#ffffff');
    const adjusted = adjustForContrast(rgb('#7dd3fc'), white, CONTRAST.text, 'darker');
    expect(contrastRatio(adjusted, white)).toBeGreaterThanOrEqual(CONTRAST.text);
    const already = rgb('#0b0f14');
    expect(adjustForContrast(already, white, CONTRAST.text, 'darker')).toEqual(already);
  });
});

describe('brand palette', () => {
  const hexColour = fc
    .tuple(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([r, g, b]) => toHex({ r, g, b }));

  it('meets WCAG AA for every brand colour in both themes', () => {
    fc.assert(
      fc.property(hexColour, (hex) => {
        const palette = deriveBrandPalette(hex);
        for (const theme of ['light', 'dark'] as const) {
          const accent = palette[theme];
          const surface = rgb(SURFACES[theme]);
          expect(contrastRatio(rgb(accent.onAccent), rgb(accent.accent))).toBeGreaterThanOrEqual(
            CONTRAST.text,
          );
          expect(
            contrastRatio(rgb(accent.onAccent), rgb(accent.accentHover)),
          ).toBeGreaterThanOrEqual(CONTRAST.text);
          expect(contrastRatio(rgb(accent.accentText), surface)).toBeGreaterThanOrEqual(
            CONTRAST.text,
          );
          expect(
            contrastRatio(rgb(accent.accentText), rgb(accent.accentSubtle)),
          ).toBeGreaterThanOrEqual(CONTRAST.text);
          expect(contrastRatio(rgb(accent.ring), surface)).toBeGreaterThanOrEqual(CONTRAST.ui);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('keeps an already accessible brand colour unchanged for filled controls', () => {
    expect(deriveBrandPalette('#0f766e').light.accent).toBe('#0f766e');
    expect(deriveBrandPalette('#0f766e').light.onAccent).toBe('#ffffff');
  });

  it('uses dark text on very light brand colours', () => {
    const palette = deriveBrandPalette('#fde047');
    expect(palette.light.onAccent).toBe('#0b0f14');
    expect(palette.light.accent).toBe('#fde047');
  });

  it('falls back for invalid input and exposes CSS variables for both themes', () => {
    expect(deriveBrandPalette('not-a-colour')).toEqual(deriveBrandPalette('#0f766e'));
    const variables = brandStyleVariables(deriveBrandPalette('#2563eb'));
    expect(Object.keys(variables)).toHaveLength(12);
    expect(variables['--brand-light-accent']).toMatch(/^#[0-9a-f]{6}$/);
    expect(variables['--brand-dark-ring']).toMatch(/^#[0-9a-f]{6}$/);
  });
});
