'use client';

import { useSyncExternalStore } from 'react';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES, type Locale } from '@formtools/shared/i18n';
import { FALLBACK_MESSAGES } from '@formtools/shared/i18n/fallback';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES, splitLocale } from '@formtools/shared/routes';
import { buttonClassName } from '@formtools/ui/components/button';
import { errorDigest, fillPlaceholders } from '@/lib/placeholders';
import { STORAGE_KEYS } from '@/lib/storage-keys';
import {
  DARK_SCHEME_QUERY,
  isThemePreference,
  resolveTheme,
  type ResolvedTheme,
} from '@/lib/theme';
import { FONT_VARIABLES } from './fonts';
import './globals.css';

const subscribeNever = () => () => undefined;

function currentLocale(): Locale {
  return splitLocale(window.location.pathname, LOCALES).locale;
}

function currentTheme(): ResolvedTheme {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEYS.theme);
  } catch {
    // Storage is blocked: follow the operating system.
  }
  const preference = isThemePreference(stored) ? stored : 'system';
  return resolveTheme(preference, window.matchMedia(DARK_SCHEME_QUERY).matches);
}

/**
 * Shown when the root layout itself fails, so it renders its own document. It needs nothing
 * from the server (no catalogs, no settings: the failure may be exactly there) and reads the
 * locale from the address and the theme from the visitor's saved choice.
 */
export default function GlobalError({
  error,
  retry,
}: {
  readonly error: unknown;
  readonly retry: () => void;
}) {
  const locale = useSyncExternalStore(subscribeNever, currentLocale, () => DEFAULT_LOCALE);
  const theme = useSyncExternalStore(subscribeNever, currentTheme, () => 'light' as const);
  const meta = LOCALE_META[locale];
  const copy = FALLBACK_MESSAGES[locale];
  const digest = errorDigest(error);

  return (
    <html lang={meta.htmlLang} dir={meta.dir} data-theme={theme} className={FONT_VARIABLES}>
      <body className="flex min-h-dvh flex-col">
        <title>{copy['errorPage.title']}</title>
        <main
          {...pageTypeAttribute('error')}
          className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-16"
        >
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {copy['errorPage.title']}
          </h1>
          <p className="mt-3 text-lg text-pretty text-fg-muted">{copy['errorPage.body']}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className={buttonClassName()} onClick={retry}>
              {copy['errorPage.retry']}
            </button>
            {/* A full page load on purpose: the app shell is what failed. */}
            <a
              href={localizePath(locale, ROUTES.home())}
              className={buttonClassName({ variant: 'secondary' })}
            >
              {copy['errorPage.homeLink']}
            </a>
          </div>
          {digest === null ? null : (
            <p className="mt-6 text-sm text-fg-subtle">
              {fillPlaceholders(copy['errorPage.reference'], { digest })}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
