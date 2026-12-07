/**
 * Brand accent palette (AGENTS.md §6): the owner picks one colour in Settings; every shade the UI
 * needs is derived from it and checked against WCAG 2.2 contrast, for light and dark themes.
 * Lightness is adjusted in OKLCH so derived shades keep the brand's hue.
 */

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Page backgrounds of the two themes (must match --surface in theme.css; a test checks it). */
export const SURFACES = { light: '#ffffff', dark: '#0b0f14' } as const;
export type ThemeName = keyof typeof SURFACES;

/** Light-theme text colours from theme.css (checked by theme.test.ts), for generated images. */
export const INK = { fg: '#0b0f14', fgMuted: '#4b5563' } as const;

/** WCAG 2.2: normal text 4.5:1, non-text UI parts (focus rings, borders) 3:1. */
export const CONTRAST = { text: 4.5, ui: 3 } as const;

const HEX = /^#([0-9a-f]{6})$/i;

export function parseHex(hex: string): Rgb | null {
  const match = HEX.exec(hex.trim());
  if (match?.[1] === undefined) return null;
  const value = Number.parseInt(match[1], 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

export function toHex({ r, g, b }: Rgb): string {
  const part = (channel: number) =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(value: number): number {
  const v = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return v * 255;
}

/** WCAG 2.x relative luminance. */
export function relativeLuminance(color: Rgb): number {
  return (
    0.2126 * srgbToLinear(color.r) + 0.7152 * srgbToLinear(color.g) + 0.0722 * srgbToLinear(color.b)
  );
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [light, dark] = la > lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
}

interface Oklch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

function toOklch(color: Rgb): Oklch {
  const r = srgbToLinear(color.r);
  const g = srgbToLinear(color.g);
  const b = srgbToLinear(color.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

/** OKLCH → sRGB, or null when the colour lies outside the sRGB gamut. */
function fromOklchExact({ l: L, c, h }: Oklch): Rgb | null {
  const A = c * Math.cos(h);
  const B = c * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const EPSILON = 1e-4;
  if (linear.some((value) => value < -EPSILON || value > 1 + EPSILON)) return null;
  const [r = 0, g = 0, b = 0] = linear.map((value) =>
    linearToSrgb(Math.min(1, Math.max(0, value))),
  );
  return { r, g, b };
}

/** OKLCH → sRGB, reducing chroma until the colour fits the gamut (keeps lightness and hue). */
function fromOklch(color: Oklch): Rgb {
  let low = 0;
  let high = color.c;
  let best = fromOklchExact({ ...color, c: 0 }) ?? { r: 0, g: 0, b: 0 };
  const exact = fromOklchExact(color);
  if (exact !== null) return exact;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    const candidate = fromOklchExact({ ...color, c: middle });
    if (candidate === null) {
      high = middle;
    } else {
      best = candidate;
      low = middle;
    }
  }
  return best;
}

const quantize = (color: Rgb): Rgb => parseHex(toHex(color)) ?? color;

/**
 * Moves the colour's OKLCH lightness towards black (`darker`) or white until it reaches
 * `target` contrast against `against`. Returns the closest passing shade to the original.
 */
export function adjustForContrast(
  color: Rgb,
  against: Rgb,
  target: number,
  direction: 'darker' | 'lighter',
): Rgb {
  if (contrastRatio(quantize(color), against) >= target) return quantize(color);
  const start = toOklch(color);
  let low = start.l;
  let high = direction === 'darker' ? 0 : 1;
  let best = quantize(fromOklch({ ...start, l: high }));
  for (let step = 0; step < 32; step += 1) {
    const middle = (low + high) / 2;
    const candidate = quantize(fromOklch({ ...start, l: middle }));
    if (contrastRatio(candidate, against) >= target) {
      best = candidate;
      high = middle;
    } else {
      low = middle;
    }
  }
  return best;
}

function mix(a: Rgb, b: Rgb, amountOfB: number): Rgb {
  return quantize({
    r: a.r + (b.r - a.r) * amountOfB,
    g: a.g + (b.g - a.g) * amountOfB,
    b: a.b + (b.b - a.b) * amountOfB,
  });
}

export interface ThemeAccent {
  /** Filled controls (primary buttons, active chips). */
  readonly accent: string;
  readonly accentHover: string;
  /** Text and icons on `accent` (≥ 4.5:1). */
  readonly onAccent: string;
  /** Accent-coloured text and links on the page and on `accentSubtle` (≥ 4.5:1). */
  readonly accentText: string;
  /** Tinted backgrounds (selected states, badges). */
  readonly accentSubtle: string;
  /** Focus rings and accent borders (≥ 3:1 against the page). */
  readonly ring: string;
}

export interface BrandPalette {
  readonly light: ThemeAccent;
  readonly dark: ThemeAccent;
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const NEAR_BLACK: Rgb = { r: 11, g: 15, b: 20 };

function accentFor(brand: Rgb, theme: ThemeName): ThemeAccent {
  const surface = parseHex(SURFACES[theme]) ?? WHITE;
  const towardsReadable = theme === 'light' ? 'darker' : 'lighter';
  // Filled controls: prefer white text; very light brand colours get near-black text instead.
  const whiteContrast = contrastRatio(brand, WHITE);
  const darkContrast = contrastRatio(brand, NEAR_BLACK);
  const useWhiteText = whiteContrast >= CONTRAST.text || whiteContrast >= darkContrast;
  const onAccent = useWhiteText ? WHITE : NEAR_BLACK;
  const accent = adjustForContrast(
    brand,
    onAccent,
    CONTRAST.text,
    useWhiteText ? 'darker' : 'lighter',
  );
  const accentHover = adjustForContrast(
    fromOklch({ ...toOklch(accent), l: toOklch(accent).l + (useWhiteText ? -0.06 : 0.06) }),
    onAccent,
    CONTRAST.text,
    useWhiteText ? 'darker' : 'lighter',
  );
  const accentSubtle = mix(surface, brand, theme === 'light' ? 0.1 : 0.18);
  // Text must stay readable on both the page and the tinted background.
  const darkerOfSurfaces =
    relativeLuminance(accentSubtle) < relativeLuminance(surface) ? accentSubtle : surface;
  const lighterOfSurfaces = darkerOfSurfaces === surface ? accentSubtle : surface;
  const textBackground = theme === 'light' ? darkerOfSurfaces : lighterOfSurfaces;
  const accentText = adjustForContrast(brand, textBackground, CONTRAST.text, towardsReadable);
  const ring = adjustForContrast(brand, surface, CONTRAST.ui, towardsReadable);
  return {
    accent: toHex(accent),
    accentHover: toHex(accentHover),
    onAccent: toHex(onAccent),
    accentText: toHex(accentText),
    accentSubtle: toHex(accentSubtle),
    ring: toHex(ring),
  };
}

/** The palette for a `#rrggbb` brand colour (invalid input falls back to `fallback`). */
export function deriveBrandPalette(hex: string, fallback = '#0f766e'): BrandPalette {
  const brand = parseHex(hex) ?? parseHex(fallback) ?? NEAR_BLACK;
  return { light: accentFor(brand, 'light'), dark: accentFor(brand, 'dark') };
}

/** Palette keys and the CSS variable names theme.css reads them from. */
const VARIABLES: readonly (readonly [keyof ThemeAccent, string])[] = [
  ['accent', 'accent'],
  ['accentHover', 'accent-hover'],
  ['onAccent', 'on-accent'],
  ['accentText', 'accent-text'],
  ['accentSubtle', 'accent-subtle'],
  ['ring', 'ring'],
];

/**
 * CSS custom properties for the `<html>` style attribute. theme.css picks the light or dark set,
 * so no `<style>` element or inline script is needed for brand colours.
 */
export function brandStyleVariables(palette: BrandPalette): Record<`--${string}`, string> {
  const variables: Record<`--${string}`, string> = {};
  for (const theme of ['light', 'dark'] as const) {
    for (const [key, name] of VARIABLES) {
      variables[`--brand-${theme}-${name}`] = palette[theme][key];
    }
  }
  return variables;
}
