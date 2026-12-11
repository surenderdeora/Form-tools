/**
 * The guides (AGENTS.md §5: at most six in v1), in the order the guides page lists them. Each
 * names the tools it explains, the most useful first: the guide page links to them and their
 * pages link back to the guide.
 */
import type { ToolSlug } from '@formtools/shared/tools';

export interface GuideDefinition {
  readonly slug: string;
  /** The tools the guide explains, the most useful first. */
  readonly tools: readonly ToolSlug[];
}

export const GUIDES = [
  {
    slug: 'why-form-uploads-get-rejected',
    tools: [
      'resize-image-to-kb',
      'photo-resizer',
      'signature-resizer',
      'image-size-checker',
      'image-converter',
      'increase-image-size-kb',
      'compress-pdf',
    ],
  },
  {
    slug: 'kb-pixels-and-dpi',
    tools: ['image-size-checker', 'resize-image-to-kb', 'photo-resizer', 'change-image-dpi'],
  },
  {
    slug: 'scan-signature-with-phone',
    tools: ['signature-resizer', 'image-size-checker', 'crop-image'],
  },
  {
    slug: 'passport-size-photo-at-home',
    tools: ['photo-resizer', 'crop-image', 'add-name-date-on-photo', 'image-size-checker'],
  },
  {
    slug: 'reduce-pdf-size-for-upload',
    tools: ['compress-pdf', 'jpg-to-pdf', 'split-pdf', 'merge-pdf'],
  },
] as const satisfies readonly GuideDefinition[];
export type GuideSlug = (typeof GUIDES)[number]['slug'];

/** Every guide slug, in the guides' order. */
export const GUIDE_SLUGS: readonly GuideSlug[] = GUIDES.map((guide) => guide.slug);

export function isGuideSlug(slug: string): slug is GuideSlug {
  return GUIDES.some((guide) => guide.slug === slug);
}

/** The guides that explain a tool, in the guides' order. */
export function guideSlugsForTool(tool: ToolSlug): GuideSlug[] {
  return GUIDES.filter((guide) => guide.tools.some((slug: ToolSlug) => slug === tool)).map(
    (guide) => guide.slug,
  );
}

/** The tools a guide explains, the most useful first. */
export function toolsOfGuide(slug: GuideSlug): readonly ToolSlug[] {
  return GUIDES.find((guide) => guide.slug === slug)?.tools ?? [];
}

/**
 * Ids the guide page gives its own parts. A heading of a guide never takes one, so a link to a
 * heading always reaches the heading.
 */
export const GUIDE_PAGE_IDS: readonly string[] = ['main', 'guide-tools', 'more-guides'];
