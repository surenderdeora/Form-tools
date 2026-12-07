/**
 * Text for the generated brand images (ADR-0047). next/og draws with the one font it bundles,
 * Geist, which covers Latin script only, and Satori has no text shaping for scripts such as
 * Devanagari. For any character outside that font it would also download a font or emoji images
 * from a public CDN while rendering. Generated images therefore show only characters the bundled
 * font has, and fall back to the site's hostname for anything else.
 */
import { graphemeLength, truncateGraphemes } from '@formtools/shared/seo';
import { monogramOf } from '@formtools/ui/monogram';

/** Code point ranges the bundled font draws (a test checks them against its character map). */
export const DRAWABLE_RANGES: readonly (readonly [number, number])[] = [
  [0x20, 0x7e], // Basic Latin
  [0xa0, 0xac], // Latin-1 Supplement, without the soft hyphen
  [0xae, 0xff],
  [0x2013, 0x2014], // – —
  [0x2018, 0x2019], // ‘ ’
  [0x201c, 0x201d], // “ ”
  [0x2022, 0x2022], // •
  [0x2026, 0x2026], // …
  [0x20ac, 0x20ac], // €
  [0x20b9, 0x20b9], // ₹
  [0x2122, 0x2122], // ™
];

export function isDrawable(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code === undefined || !DRAWABLE_RANGES.some(([from, to]) => code >= from && code <= to)) {
      return false;
    }
  }
  return true;
}

/** The monogram of the site name, or of the first hostname label when the font cannot draw it. */
export function imageMonogram(siteName: string, siteUrl: string): string {
  const own = monogramOf(siteName);
  if (isDrawable(own)) return own;
  const fromHost = monogramOf(new URL(siteUrl).hostname.split('.')[0] ?? '');
  return isDrawable(fromHost) ? fromHost : '?';
}

/** Longest description on the share card: two lines at its font size. */
export const CARD_DESCRIPTION_MAX = 100;

export interface CardTextInput {
  readonly siteName: string;
  readonly tagline: string;
  /** Shown when the tagline is empty or cannot be drawn. */
  readonly fallbackDescription: string;
  readonly siteUrl: string;
}

export interface CardText {
  readonly monogram: string;
  readonly name: string;
  /** Font size in px that keeps the name within two lines. */
  readonly nameSize: number;
  readonly description: string;
  readonly host: string;
}

function nameSizeFor(name: string): number {
  const length = graphemeLength(name);
  if (length <= 18) return 88;
  if (length <= 28) return 72;
  return 60;
}

export function cardText(input: CardTextInput): CardText {
  const host = new URL(input.siteUrl).host;
  const name = isDrawable(input.siteName) ? input.siteName : host;
  const description =
    [input.tagline, input.fallbackDescription].find((text) => text !== '' && isDrawable(text)) ??
    '';
  return {
    monogram: imageMonogram(input.siteName, input.siteUrl),
    name,
    nameSize: nameSizeFor(name),
    description: truncateGraphemes(description, CARD_DESCRIPTION_MAX),
    host,
  };
}
