/**
 * Fallback rewrites (next.config.ts): Next.js applies them only after every page and dynamic
 * route failed to match, just before its built-in 404. The proxy has already moved English
 * pages under `/en`, so the first segment says which prerendered not-found page to serve.
 */
import { DEFAULT_LOCALE, LOCALES } from '@formtools/shared/i18n';
import { ROUTES } from '@formtools/shared/routes';

export interface Rewrite {
  readonly source: string;
  readonly destination: string;
}

export function notFoundRewrites(): Rewrite[] {
  const target = ROUTES.notFound();
  return [
    { source: `/:locale(${LOCALES.join('|')})/:path*`, destination: `/:locale${target}` },
    // Paths the proxy leaves alone (files such as /missing.png) get the default-locale page.
    { source: '/:path*', destination: `/${DEFAULT_LOCALE}${target}` },
  ];
}
