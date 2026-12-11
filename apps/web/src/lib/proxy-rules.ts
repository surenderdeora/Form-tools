/**
 * What proxy.ts does with a request, as a pure function (unit-tested; the proxy only executes
 * the decision).
 */
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@formtools/shared/i18n';
import {
  isApiPath,
  isSlug,
  presetPageTarget,
  splitLocale,
  WEB_INTERNAL_PREFIX,
  type PresetPageTarget,
} from '@formtools/shared/routes';
import type { ProxySettings } from './proxy-settings';

export type ProxyDecision =
  | { readonly kind: 'maintenance'; readonly locale: Locale; readonly retryAfterSeconds: number }
  | { readonly kind: 'indexnow-key'; readonly key: string }
  /** A preset page that is not published: the prerendered 404 page in `locale` (ADR-0071). */
  | { readonly kind: 'not-found'; readonly locale: Locale }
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

/**
 * Whether a preset page may render: only a published preset's, as the settings list them. A path
 * whose first segment names no locale, or whose slug no preset can have, never is one. Before the
 * settings were ever loaded, the page itself says whether it exists (fail-open; ADR-0071).
 */
function mayRender(target: PresetPageTarget, settings: ProxySettings | null): boolean {
  if (target.locale === null || !isSlug(target.slug)) return false;
  return settings === null || settings.presetPages.has(target.path);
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
  // Preset pages render on their first visit (ADR-0071), so no other address may reach them.
  const preset = presetPageTarget(pathname);
  if (preset !== null && !mayRender(preset, settings)) {
    return { kind: 'not-found', locale: preset.locale ?? DEFAULT_LOCALE };
  }
  if (isApiPath(pathname) || pathname.startsWith(WEB_INTERNAL_PREFIX) || isFilePath(pathname)) {
    return { kind: 'pass' };
  }
  return { kind: 'localize' };
}
