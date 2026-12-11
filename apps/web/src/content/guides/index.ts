/**
 * The guides' copy in every locale (AGENTS.md §5, §8). A new locale adds its table here, which
 * `Record<Locale, …>` makes a type error until it has every guide.
 */
import type { Locale } from '@formtools/shared/i18n';
import { isGuideSlug } from './catalog';
import { EN_GUIDES } from './en';
import { HI_GUIDES } from './hi';
import type { GuideContent, GuideContentContext, GuideTable } from './types';

export {
  GUIDE_PAGE_IDS,
  GUIDE_SLUGS,
  GUIDES,
  guideSlugsForTool,
  isGuideSlug,
  toolsOfGuide,
} from './catalog';
export type { GuideDefinition, GuideSlug } from './catalog';
export type { GuideContent, GuideContentContext } from './types';

const GUIDE_CONTENT: Readonly<Record<Locale, GuideTable>> = { en: EN_GUIDES, hi: HI_GUIDES };

/** A guide's copy in a locale, or null when no guide has the slug. */
export function guideContent(
  locale: Locale,
  slug: string,
  context: GuideContentContext,
): GuideContent | null {
  return isGuideSlug(slug) ? GUIDE_CONTENT[locale][slug](context) : null;
}
