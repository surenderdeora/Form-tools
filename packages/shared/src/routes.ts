/**
 * Locale-aware path builders (AGENTS.md §4). Pages, navigation, sitemap, canonical URLs and the
 * search index all use these; no other module writes a path string by hand.
 */
import { DEFAULT_LOCALE, type Locale } from './i18n/index';

export type AppPath = `/${string}`;

export const HUBS = [
  'image-tools',
  'pdf-tools',
  'calculators',
  'exams',
  'passport-visa-photo',
] as const;
export type Hub = (typeof HUBS)[number];

export const LEGAL_PAGES = [
  'about',
  'contact',
  'privacy',
  'terms',
  'disclaimer',
  'cookies',
] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

/** Locale-neutral paths (the active locale prefix is added by `localizePath`). */
export const ROUTES = {
  home: (): AppPath => '/',
  hub: (hub: Hub): AppPath => `/${hub}`,
  tool: (slug: string): AppPath => `/${slug}`,
  exam: (slug: string): AppPath => `/exams/${slug}`,
  guides: (): AppPath => '/guides',
  guide: (slug: string): AppPath => `/guides/${slug}`,
  legal: (page: LegalPage): AppPath => `/${page}`,
  search: (): AppPath => '/search',
  offline: (): AppPath => '/offline',
} as const;

/** Top-level public path segments that are not tools (used to validate slugs and ADMIN_PATH). */
export const RESERVED_SEGMENTS: readonly string[] = [
  ...HUBS,
  ...LEGAL_PAGES,
  'guides',
  'search',
  'offline',
  'api',
  'e',
  'v1',
  'media',
  'sitemap.xml',
  'robots.txt',
  'ads.txt',
  'opensearch.xml',
  'manifest.webmanifest',
  'llms.txt',
  'sw.js',
];

/** Adds the locale prefix (`/hi/...`); the default locale has no prefix (localePrefix: as-needed). */
export function localizePath(locale: Locale, path: AppPath): AppPath {
  if (locale === DEFAULT_LOCALE) return path;
  return path === '/' ? `/${locale}` : `/${locale}${path}`;
}

/** Absolute URL for canonical/hreflang/sitemap use. `siteUrl` is an origin without a slash. */
export function absoluteUrl(siteUrl: string, path: AppPath): string {
  return path === '/' ? `${siteUrl}/` : `${siteUrl}${path}`;
}

/** Strips a locale prefix: `/hi/compress-pdf` → { locale: 'hi', path: '/compress-pdf' }. */
export function splitLocale(
  pathname: string,
  locales: readonly Locale[],
): {
  readonly locale: Locale;
  readonly path: AppPath;
} {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname);
  const first = match?.[1];
  const found = locales.find((candidate) => candidate === first);
  if (found !== undefined && found !== DEFAULT_LOCALE) {
    const rest = match?.[2];
    return { locale: found, path: rest === undefined || rest === '' ? '/' : (rest as AppPath) };
  }
  return {
    locale: DEFAULT_LOCALE,
    path: (pathname.startsWith('/') ? pathname : `/${pathname}`) as AppPath,
  };
}

/** Public API endpoints (served by apps/api behind the same origin). */
export const API_ROUTES = {
  events: '/e',
  eventsPing: '/e/ping',
  healthz: '/healthz',
  readyz: '/readyz',
  publicSettings: '/v1/public/settings',
  publicPresets: '/v1/public/presets',
  publicContent: '/v1/public/content',
  publicGuides: '/v1/public/guides',
  publicRedirects: '/v1/public/redirects',
  contact: '/v1/contact',
  cspReport: '/v1/csp-report',
  openapi: '/v1/openapi.json',
  admin: '/v1/admin',
} as const;

/** Internal Next.js route that receives HMAC-signed revalidation requests from the API. */
export const WEB_INTERNAL_ROUTES = {
  revalidate: '/api/internal/revalidate',
  health: '/api/internal/health',
} as const;
