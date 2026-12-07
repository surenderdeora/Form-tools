import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BRAND_COLOR } from '@formtools/shared/schemas/settings';
import {
  contrastRatio,
  CONTRAST,
  deriveBrandPalette,
  INK,
  parseHex,
  SURFACES,
  type Rgb,
} from './brand';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

/** `--name: #hex` and `--name: var(--brand-…, #hex)` declarations of one top-level block. */
function tokens(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no ${selector} block`);
  const block = css.slice(start, css.indexOf('\n}', start));
  const values = new Map<string, string>();
  for (const match of block.matchAll(/--([\w-]+):\s*(?:var\(--[\w-]+,\s*)?(#[0-9a-f]{6})\)?;/gi)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) values.set(name, value.toLowerCase());
  }
  return values;
}

const THEMES = { light: tokens(':root'), dark: tokens("[data-theme='dark']") } as const;

function colour(theme: keyof typeof THEMES, name: string): Rgb {
  const value = THEMES[theme].get(name);
  const parsed = value === undefined ? null : parseHex(value);
  if (parsed === null) throw new Error(`${theme} theme has no colour --${name}`);
  return parsed;
}

describe('theme tokens', () => {
  it('use the page backgrounds brand.ts computes contrast against', () => {
    expect(THEMES.light.get('surface')).toBe(SURFACES.light);
    expect(THEMES.dark.get('surface')).toBe(SURFACES.dark);
  });

  it('give generated images the light theme text colours', () => {
    expect(THEMES.light.get('fg')).toBe(INK.fg);
    expect(THEMES.light.get('fg-muted')).toBe(INK.fgMuted);
  });

  it.each(['light', 'dark'] as const)('meet WCAG AA in the %s theme', (theme) => {
    const backgrounds = ['surface', 'surface-raised', 'surface-sunken'];
    for (const text of [
      'fg',
      'fg-muted',
      'fg-subtle',
      'success',
      'warning',
      'danger',
      'accent-text',
    ]) {
      for (const background of backgrounds) {
        expect(
          contrastRatio(colour(theme, text), colour(theme, background)),
          `--${text} on --${background}`,
        ).toBeGreaterThanOrEqual(CONTRAST.text);
      }
    }
    for (const status of ['success', 'warning', 'danger', 'accent-text']) {
      const subtle = status === 'accent-text' ? 'accent-subtle' : `${status}-subtle`;
      expect(
        contrastRatio(colour(theme, status), colour(theme, subtle)),
        `--${status} on --${subtle}`,
      ).toBeGreaterThanOrEqual(CONTRAST.text);
    }
    expect(
      contrastRatio(colour(theme, 'on-accent'), colour(theme, 'accent')),
    ).toBeGreaterThanOrEqual(CONTRAST.text);
    for (const ui of ['border-strong', 'ring']) {
      expect(
        contrastRatio(colour(theme, ui), colour(theme, 'surface')),
        `--${ui}`,
      ).toBeGreaterThanOrEqual(CONTRAST.ui);
    }
  });

  it('fall back to the palette derived from the default brand colour', () => {
    const palette = deriveBrandPalette(DEFAULT_BRAND_COLOR);
    for (const theme of ['light', 'dark'] as const) {
      const expected = palette[theme];
      expect({
        accent: THEMES[theme].get('accent'),
        accentHover: THEMES[theme].get('accent-hover'),
        onAccent: THEMES[theme].get('on-accent'),
        accentText: THEMES[theme].get('accent-text'),
        accentSubtle: THEMES[theme].get('accent-subtle'),
        ring: THEMES[theme].get('ring'),
      }).toEqual(expected);
    }
  });
});
