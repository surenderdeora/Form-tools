/**
 * What proxy.ts does with a request, as a pure function (unit-tested; the proxy only executes
 * the decision).
 */
import { LOCALES, type Locale } from '@formtools/shared/i18n';
import { isApiPath, splitLocale, WEB_INTERNAL_PREFIX } from '@formtools/shared/routes';
import type { ProxySettings } from './proxy-settings';

export type ProxyDecision =
  | { readonly kind: 'maintenance'; readonly locale: Locale; readonly retryAfterSeconds: number }
  | { readonly kind: 'indexnow-key'; readonly key: string }
  /** Files, API and internal routes: served as they are, without locale handling. */
  | { readonly kind: 'pass' }
  /** Pages: next-intl adds the default locale or validates the prefix. */
  | { readonly kind: 'localize' };

/** Health checks, revalidation and the API keep working during maintenance. */
function isMaintenanceExempt(pathname: string): boolean {
  return pathname.startsWith(WEB_INTERNAL_PREFIX) || isApiPath(pathname);
}

/** A last path segment with an extension (`/robots.txt`, `/icon.png`) is a file, not a page. */
export function isFilePath(pathname: string): boolean {
  return /\/[^/]*\.[a-z0-9]+$/i.test(pathname);
}

export function decideProxy(pathname: string, settings: ProxySettings | null): ProxyDecision {
  if (settings?.maintenance.enabled === true && !isMaintenanceExempt(pathname)) {
    return {
      kind: 'maintenance',
      locale: splitLocale(pathname, LOCALES).locale,
      retryAfterSeconds: settings.maintenance.retryAfterSeconds,
    };
  }
  const key = settings?.indexNowKey ?? null;
  if (key !== null && pathname === `/${key}.txt`) return { kind: 'indexnow-key', key };
  if (isApiPath(pathname) || pathname.startsWith(WEB_INTERNAL_PREFIX) || isFilePath(pathname)) {
    return { kind: 'pass' };
  }
  return { kind: 'localize' };
}
