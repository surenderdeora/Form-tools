'use client';

import { Languages } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { LOCALE_META, LOCALES, type Locale } from '@formtools/shared/i18n';
import { localizePath, ROUTES, splitLocale } from '@formtools/shared/routes';
import { useHydrated } from './use-hydrated';

export interface LanguageSwitcherProps {
  readonly locale: Locale;
  readonly label: string;
}

/**
 * Links to the same page in the other languages. The static HTML links to the other locale's
 * home page; after hydration the links point at the current page (the browser URL is only
 * known on the client because pages are served through proxy rewrites).
 */
export function LanguageSwitcher({ locale, label }: LanguageSwitcherProps) {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const path = hydrated ? splitLocale(pathname, LOCALES).path : ROUTES.home();
  return (
    <div className="flex items-center">
      <Languages aria-hidden="true" className="hidden size-4 text-fg-subtle sm:block" />
      <span className="sr-only">{label}:</span>
      {LOCALES.filter((other) => other !== locale).map((other) => (
        <a
          key={other}
          href={localizePath(other, path)}
          hrefLang={LOCALE_META[other].htmlLang}
          lang={LOCALE_META[other].htmlLang}
          className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg"
        >
          {LOCALE_META[other].nativeName}
        </a>
      ))}
    </div>
  );
}
