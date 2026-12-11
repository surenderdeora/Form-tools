/**
 * Which tool and size preset pages exist (ADR-0064). Every slug is generated, but a page renders
 * only while its tool is visible and it has copy in the locale; any other slug renders the 404
 * view. The page, the sitemap and llms.txt all ask this one function, so they always agree.
 */
import type { Locale } from '@formtools/shared/i18n';
import {
  isToolVisible,
  resolveToolPage,
  type ToolPageTarget,
  type VisibilityContext,
} from '@formtools/shared/tools';
import { hasToolPageContent } from '@/content/tools';

/** The tool or size preset page of a slug in a locale, or null while it does not exist. */
export function publicToolPage(
  slug: string,
  locale: Locale,
  visibility: VisibilityContext,
): ToolPageTarget | null {
  const page = resolveToolPage(slug);
  if (page === null || !isToolVisible(page.tool, visibility)) return null;
  return hasToolPageContent(locale, slug) ? page : null;
}
