/**
 * Localized views of the guides (AGENTS.md §5): their copy with the workspace's labels filled in,
 * and the links that list them on the guides page, under each guide and on tool pages.
 */
import { getMessages } from 'next-intl/server';
import type { DayKey } from '@formtools/shared/dates';
import { DEFAULT_LOCALE, type Locale } from '@formtools/shared/i18n';
import { localizePath, ROUTES, type AppPath } from '@formtools/shared/routes';
import { GUIDE_SLUGS, guideContent, type GuideContent, type GuideSlug } from '@/content/guides';

export interface GuideLink {
  readonly slug: GuideSlug;
  /** The guide's H1, the name people see in lists. */
  readonly title: string;
  readonly description: string;
  readonly href: AppPath;
}

/** A guide's copy in a locale, quoting that locale's labels; null when no guide has the slug. */
export async function guideCopy(locale: Locale, slug: string): Promise<GuideContent | null> {
  const messages = await getMessages({ locale });
  return guideContent(locale, slug, { settings: messages.workspace.settings });
}

/** Links to guides, in the order given. */
export async function guideLinks(
  locale: Locale,
  slugs: readonly GuideSlug[],
): Promise<GuideLink[]> {
  const messages = await getMessages({ locale });
  return slugs.flatMap((slug): GuideLink[] => {
    const content = guideContent(locale, slug, { settings: messages.workspace.settings });
    if (content === null) return [];
    return [
      {
        slug,
        title: content.h1,
        description: content.description,
        href: localizePath(locale, ROUTES.guide(slug)),
      },
    ];
  });
}

/**
 * The day each guide was last reviewed, as its pages show it: the same in every locale, because
 * both languages change together (CONTENT_GUIDE.md; the guides' content tests check it).
 */
export async function guideReviewDays(): Promise<ReadonlyMap<GuideSlug, DayKey>> {
  const messages = await getMessages({ locale: DEFAULT_LOCALE });
  return new Map(
    GUIDE_SLUGS.flatMap((slug): [GuideSlug, DayKey][] => {
      const content = guideContent(DEFAULT_LOCALE, slug, { settings: messages.workspace.settings });
      return content === null ? [] : [[slug, content.lastReviewed]];
    }),
  );
}
