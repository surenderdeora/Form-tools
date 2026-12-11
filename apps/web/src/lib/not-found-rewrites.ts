/**
 * Fallback rewrites (next.config.ts): Next.js applies them only after every page and dynamic
 * route failed to match, just before its built-in 404. The proxy has already moved English
 * pages under `/en`, so the first segment says which prerendered not-found page to serve.
 */
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@formtools/shared/i18n';
import { ROUTES } from '@formtools/shared/routes';

export interface Rewrite {
  readonly source: string;
  readonly destination: string;
}

/** The internal path of the prerendered 404 page in `locale`, as rewrites name it. */
export function notFoundPagePath(locale: Locale): string {
  return `/${locale}${ROUTES.notFound()}`;
}

export function notFoundRewrites(): Rewrite[] {
  return [
    {
      source: `/:locale(${LOCALES.join('|')})/:path*`,
      destination: `/:locale${ROUTES.notFound()}`,
    },
    // Paths the proxy leaves alone (files such as /missing.png) get the default-locale page.
    { source: '/:path*', destination: notFoundPagePath(DEFAULT_LOCALE) },
  ];
}
