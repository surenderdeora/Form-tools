/**
 * Locale-aware path builders (AGENTS.md §4). Pages, navigation, sitemap, canonical URLs and the
 * search index all use these; no other module writes a path string by hand.
 */
import { DEFAULT_LOCALE, LOCALES, type Locale } from './i18n/index';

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

/** The trust pages in two groups, as the footer and llms.txt list them. */
export const COMPANY_PAGES = ['about', 'contact'] as const satisfies readonly LegalPage[];
export const POLICY_PAGES = [
  'privacy',
  'terms',
  'disclaimer',
  'cookies',
] as const satisfies readonly LegalPage[];

/**
 * Slugs of tools, presets and guides: words of lowercase letters and digits joined by single
 * hyphens, 2 to 80 characters (the schemas validate them with the same rule).
 */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_LENGTH = { min: 2, max: 80 } as const;

export function isSlug(value: string): boolean {
  return (
    value.length >= SLUG_LENGTH.min && value.length <= SLUG_LENGTH.max && SLUG_PATTERN.test(value)
  );
}

/** Query parameter of the search page (`/search?q=…`): its form, its results and OpenSearch. */
export const SEARCH_QUERY_PARAM = 'q';

/** Locale-neutral paths (the active locale prefix is added by `localizePath`). */
export const ROUTES = {
  home: (): AppPath => '/',
  hub: (hub: Hub): AppPath => `/${hub}`,
  tool: (slug: string): AppPath => `/${slug}`,
  exam: (slug: string): AppPath => `/exams/${slug}`,
  passportVisa: (slug: string): AppPath => `/passport-visa-photo/${slug}`,
  guides: (): AppPath => '/guides',
  guide: (slug: string): AppPath => `/guides/${slug}`,
  legal: (page: LegalPage): AppPath => `/${page}`,
  search: (): AppPath => '/search',
  offline: (): AppPath => '/offline',
  /** Always answers 404: unmatched URLs are rewritten here so their 404 page is prerendered. */
  notFound: (): AppPath => '/page-not-found',
} as const;

/** The hubs that hold the pages of published presets (ADR-0071). */
export const PRESET_HUBS = ['exams', 'passport-visa-photo'] as const satisfies readonly Hub[];
export type PresetHub = (typeof PRESET_HUBS)[number];

/** The hub of a preset's page: exams under /exams, passport and visa presets under theirs. */
export function presetHub(kind: 'exam' | 'passport' | 'visa'): PresetHub {
  return kind === 'exam' ? 'exams' : 'passport-visa-photo';
}

/** Page of a published preset. */
export function presetPath(kind: 'exam' | 'passport' | 'visa', slug: string): AppPath {
  return `${ROUTES.hub(presetHub(kind))}/${slug}`;
}

export interface PresetPageTarget {
  /** The locale the first segment names (the default one without it); null if it names none. */
  readonly locale: Locale | null;
  /** The locale-neutral path, as `presetPath` builds it. */
  readonly path: AppPath;
  readonly slug: string;
}

/**
 * The preset page a request path reaches inside the app (`[locale]/exams/[slug]`), published or
 * not: `/exams/{slug}`, `/hi/exams/{slug}`, and `/{segment}/exams/{segment}` with any first
 * segment, which reaches it too when it looks like a file. Null for every other path. The proxy
 * answers 404 for each one that is not a published preset's page (ADR-0071).
 */
export function presetPageTarget(pathname: string): PresetPageTarget | null {
  const parts = pathname.split('/');
  if (parts[0] !== '' || (parts.length !== 3 && parts.length !== 4)) return null;
  const prefixed = parts.length === 4;
  const hub = PRESET_HUBS.find((candidate) => candidate === parts[prefixed ? 2 : 1]);
  const slug = parts[prefixed ? 3 : 2];
  if (hub === undefined || slug === undefined || slug === '') return null;
  const first = prefixed ? parts[1] : DEFAULT_LOCALE;
  return {
    locale: LOCALES.find((candidate) => candidate === first) ?? null,
    path: `${ROUTES.hub(hub)}/${slug}`,
    slug,
  };
}

/**
 * Root-level files served by route handlers outside the locale segment. The proxy never adds a
 * locale to them, and none of them is listed in the sitemap.
 */
export const SITE_FILES = {
  sitemap: '/sitemap.xml',
  robots: '/robots.txt',
  adsTxt: '/ads.txt',
  openSearch: '/opensearch.xml',
  llmsTxt: '/llms.txt',
  manifest: '/manifest.webmanifest',
  icon: '/icon.png',
  appleIcon: '/apple-icon.png',
  favicon: '/favicon.ico',
  ogImage: '/og.png',
  serviceWorker: '/sw.js',
} as const satisfies Record<string, AppPath>;

/** Top-level public path segments that are not tools (used to validate slugs and ADMIN_PATH). */
export const RESERVED_SEGMENTS: readonly string[] = [
  ...HUBS,
  ...LEGAL_PAGES,
  'guides',
  'search',
  'offline',
  'page-not-found',
  'api',
  'e',
  'v1',
  'media',
  '_next',
  ...Object.values(SITE_FILES).map((path) => path.slice(1)),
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

/**
 * Paths answered by apps/api. Caddy sends them straight to the API in production; in development
 * the web app forwards them. `/e` is matched exactly so that `/exams` stays a page.
 */
export function isApiPath(pathname: string): boolean {
  return (
    pathname === API_ROUTES.events ||
    pathname.startsWith(`${API_ROUTES.events}/`) ||
    pathname === '/v1' ||
    pathname.startsWith('/v1/')
  );
}

/** Internal Next.js routes (health check, HMAC-signed revalidation); never public pages. */
export const WEB_INTERNAL_PREFIX = '/api/internal/';
export const WEB_INTERNAL_ROUTES = {
  revalidate: `${WEB_INTERNAL_PREFIX}revalidate`,
  health: `${WEB_INTERNAL_PREFIX}health`,
} as const;
