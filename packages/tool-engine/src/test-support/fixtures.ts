/**
 * The committed binary fixtures (AGENTS.md §7) and the facts tests check them against. Written by
 * scripts/make-fixtures.ts; Node tests read them from disk and browser tests fetch them from the
 * Vitest server.
 */
import type { Orientation } from '../image/orientation';

export type Rgb = readonly [number, number, number];

/** Colours of the four quadrants of the test pattern, as it is meant to be displayed. */
export const QUADRANTS = {
  topLeft: [220, 30, 30],
  topRight: [30, 170, 30],
  bottomLeft: [30, 30, 220],
  bottomRight: [235, 210, 30],
} as const satisfies Record<string, Rgb>;

/** Displayed size of the quadrant pattern (landscape, so turns are visible in the size). */
export const PATTERN_SIZE = { width: 60, height: 40 } as const;

export const PHOTO_SIZE = { width: 1200, height: 900 } as const;
export const SIGNATURE_SIZE = { width: 600, height: 240 } as const;
export const SIGNATURE_PAPER: Rgb = [235, 232, 224];
export const SIGNATURE_INK: Rgb = [28, 38, 112];
/** Ink bounds of the signature strokes in the fixture (inclusive pixel coordinates). */
export const SIGNATURE_INK_BOUNDS = { left: 80, top: 60, right: 520, bottom: 180 } as const;
export const HUGE_SIZE = { width: 6000, height: 4000 } as const;
/** HEIC header facts: stored 4032 × 3024 turned a quarter, so displayed 3024 × 4032. */
export const HEIC_DISPLAYED = { width: 3024, height: 4032 } as const;

export const FIXTURES = {
  orientation: (orientation: Orientation) => `orientation-${String(orientation)}.jpg`,
  cmyk: 'cmyk.jpg',
  grayscale: 'grayscale.jpg',
  photo: 'photo.jpg',
  progressive: 'photo-progressive.jpg',
  density: 'density-300.jpg',
  signature: 'signature.jpg',
  transparent: 'transparent.png',
  pngDensity: 'density-300.png',
  tinyPng: 'tiny.png',
  tinyJpeg: 'tiny.jpg',
  huge: 'huge.jpg',
  heic: 'synthetic.heic',
  avif: 'pattern.avif',
  webpLossy: 'pattern.webp',
  webpLossless: 'pattern-lossless.webp',
  webpAlpha: 'pattern-alpha.webp',
  gif: 'pattern.gif',
  bmp: 'pattern.bmp',
  empty: 'empty.jpg',
  truncated: 'truncated.jpg',
  random: 'random.bin',
  pdfMultipage: 'multipage.pdf',
  pdfSingle: 'single.pdf',
  pdfEncrypted: 'encrypted.pdf',
  pdfPassword: 'encrypted-password.pdf',
  pdfCorrupt: 'corrupt.pdf',
  pdfEmpty: 'empty.pdf',
} as const;

/** Page sizes of multipage.pdf in points, as displayed (page 3 carries /Rotate 90). */
export const MULTIPAGE_PAGES = [
  { width: 595.28, height: 841.89, text: 'Page one' },
  { width: 792, height: 612, text: 'Page two' },
  { width: 841.89, height: 595.28, text: 'Page three' },
] as const;

/** Text drawn on single.pdf. */
export const SINGLE_PAGE_TEXT = 'Single page';
/** Password of encrypted-password.pdf (encrypted.pdf has an empty user password). */
export const PDF_USER_PASSWORD = 'secret';

/**
 * This package's folder, kept in a variable: Vite rewrites `new URL(template, import.meta.url)`
 * into a glob over the template, which does not reach into node_modules.
 */
export const PACKAGE_ROOT = new URL('../../', import.meta.url).href;

export function fixtureUrl(name: string): URL {
  return new URL(`../../fixtures/${name}`, import.meta.url);
}
