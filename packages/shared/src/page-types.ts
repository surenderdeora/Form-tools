/**
 * Page types (AGENTS.md §9, §11). Free of runtime dependencies so client components, such as
 * error boundaries, can mark their root without pulling validation code into the browser.
 */
export const PAGE_TYPES = [
  'home',
  'hub',
  'tool',
  'preset',
  'exam',
  'guide',
  'guides-index',
  'legal',
  'contact',
  'search',
  'offline',
  'error',
  'not-found',
  'maintenance',
  'admin',
  'setup',
  'auth',
] as const;
export type PageType = (typeof PAGE_TYPES)[number];

/**
 * Every page marks its root element with its type, e.g. `data-page-type="not-found"`. The
 * analytics tracker reads it (404 reporting) and the ad geometry tests use it to check pages.
 */
export const PAGE_TYPE_ATTRIBUTE = 'data-page-type';

export function pageTypeAttribute(type: PageType): { readonly [PAGE_TYPE_ATTRIBUTE]: PageType } {
  return { [PAGE_TYPE_ATTRIBUTE]: type };
}
