/** Loads what the sitemap and llms.txt list: the indexable pages of this render. */
import { guideReviewDays } from './guides';
import { getPageContext, type PageContext } from './page';
import { getPublishedPresets } from './presets';
import { indexablePages, type IndexablePage } from './site-pages';

export interface SiteIndex {
  readonly context: PageContext;
  readonly pages: readonly IndexablePage[];
}

/** Settings, published presets and guides, read with the pages' tags so a change shows at once. */
export async function loadSiteIndex(): Promise<SiteIndex> {
  const [context, presets, guideReviews] = await Promise.all([
    getPageContext(),
    getPublishedPresets(),
    guideReviewDays(),
  ]);
  return {
    context,
    pages: indexablePages(context.settings, context.visibility, { presets, guideReviews }),
  };
}
