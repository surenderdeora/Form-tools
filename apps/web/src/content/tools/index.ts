/**
 * Copy of the tool and size preset pages in every locale (ADR-0064). A new locale adds its table
 * here, which `Record<Locale, …>` makes a type error until it exists.
 */
import type { Locale } from '@formtools/shared/i18n';
import { EN_TOOL_CONTENT } from './en';
import { HI_TOOL_CONTENT } from './hi';
import type { ToolContentContext, ToolContentTable, ToolPageContent } from './types';

export type { ToolContentContext, ToolPageContent } from './types';

const TOOL_CONTENT: Readonly<Record<Locale, ToolContentTable>> = {
  en: EN_TOOL_CONTENT,
  hi: HI_TOOL_CONTENT,
};

/** The copy of a page in a locale, or null when the page has none. */
export function toolPageContent(
  locale: Locale,
  slug: string,
  context: ToolContentContext,
): ToolPageContent | null {
  const content = TOOL_CONTENT[locale].get(slug);
  return content === undefined ? null : content(context);
}

/** Whether a page has copy in `locale`. */
export function hasToolPageContent(locale: Locale, slug: string): boolean {
  return TOOL_CONTENT[locale].has(slug);
}

/** Page slugs with copy in `locale`. */
export function contentSlugs(locale: Locale): string[] {
  return [...TOOL_CONTENT[locale].keys()];
}
