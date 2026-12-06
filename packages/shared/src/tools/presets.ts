/**
 * Preset pages (AGENTS.md §5): real, preconfigured tools with their own copy. Capped at 25 in v1;
 * no other pages are generated automatically. Pixel presets are limited to three with clear demand
 * (sizes requested by widely used recruitment and visa application forms).
 */
import type { ToolSlug } from './types';

export const MAX_PRESET_PAGES = 25;

export interface SizePresetPage {
  readonly slug: string;
  readonly tool: ToolSlug;
  readonly kind: 'image-kb' | 'pdf-kb' | 'image-pixels';
  readonly maxKb: number | null;
  readonly minKb: number | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly lastReviewed: string;
  readonly popularity: number;
  readonly searchTerms: readonly string[];
}

const REVIEWED = '2026-12-06';

function imageKb(kb: number, popularity: number, terms: readonly string[]): SizePresetPage {
  const label = kb >= 1000 ? `${kb / 1000}mb` : `${kb}kb`;
  return {
    slug: `resize-image-to-${label}`,
    tool: 'resize-image-to-kb',
    kind: 'image-kb',
    maxKb: kb,
    minKb: null,
    width: null,
    height: null,
    lastReviewed: REVIEWED,
    popularity,
    searchTerms: [`resize image to ${label}`, `photo ${label} kaise kare`, ...terms],
  };
}

function pdfKb(kb: number, popularity: number, terms: readonly string[]): SizePresetPage {
  const label = kb >= 1000 ? `${kb / 1000}mb` : `${kb}kb`;
  return {
    slug: `compress-pdf-to-${label}`,
    tool: 'compress-pdf',
    kind: 'pdf-kb',
    maxKb: kb,
    minKb: null,
    width: null,
    height: null,
    lastReviewed: REVIEWED,
    popularity,
    searchTerms: [`compress pdf to ${label}`, `pdf ${label} kaise kare`, ...terms],
  };
}

function pixels(
  width: number,
  height: number,
  tool: ToolSlug,
  popularity: number,
  terms: readonly string[],
): SizePresetPage {
  return {
    slug: `resize-image-to-${width}x${height}-pixels`,
    tool,
    kind: 'image-pixels',
    maxKb: null,
    minKb: null,
    width,
    height,
    lastReviewed: REVIEWED,
    popularity,
    searchTerms: [
      `resize image to ${width}x${height}`,
      `${width} x ${height} pixel photo`,
      ...terms,
    ],
  };
}

export const SIZE_PRESET_PAGES: readonly SizePresetPage[] = [
  imageKb(10, 6, ['signature 10kb']),
  imageKb(20, 1, ['photo 20kb', 'image 20kb se kam']),
  imageKb(30, 5, ['photo 30kb']),
  imageKb(50, 2, ['photo 50kb', 'image under 50kb']),
  imageKb(100, 3, ['photo 100kb', 'image under 100kb']),
  imageKb(200, 4, ['photo 200kb', 'image under 200kb']),
  imageKb(500, 7, ['image 500kb']),
  imageKb(1000, 8, ['image under 1mb', 'photo 1mb']),
  pdfKb(100, 1, ['pdf under 100kb']),
  pdfKb(200, 2, ['pdf under 200kb']),
  pdfKb(500, 3, ['pdf under 500kb']),
  pdfKb(1000, 4, ['pdf under 1mb']),
  pixels(200, 230, 'photo-resizer', 1, ['bank exam photo size']),
  pixels(140, 60, 'signature-resizer', 2, ['bank exam signature size']),
  pixels(600, 600, 'photo-resizer', 3, ['2x2 inch photo pixels']),
];

export const PRESET_PAGE_BY_SLUG: ReadonlyMap<string, SizePresetPage> = new Map(
  SIZE_PRESET_PAGES.map((page) => [page.slug, page]),
);
