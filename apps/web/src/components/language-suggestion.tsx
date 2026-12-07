'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { LOCALE_META, LOCALES, matchLocale, type Locale } from '@formtools/shared/i18n';
import { localizePath, splitLocale } from '@formtools/shared/routes';
import { STORAGE_KEYS } from '@/lib/storage-keys';
import { useHydrated } from './use-hydrated';

export interface SuggestionCopy {
  readonly text: string;
  readonly action: string;
  readonly dismiss: string;
}

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.languageSuggestionDismissed) === '1';
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.languageSuggestionDismissed, '1');
  } catch {
    // Storage blocked: the banner stays hidden for this page view only.
  }
}

/**
 * A dismissible suggestion in the visitor's preferred language (AGENTS.md §8: never an
 * automatic redirect). Written in the suggested language, since that is the one they read.
 */
export function LanguageSuggestion({
  locale,
  copy,
}: {
  readonly locale: Locale;
  readonly copy: Readonly<Record<Locale, SuggestionCopy>>;
}) {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  if (!hydrated || hidden || wasDismissed()) return null;
  const preferred = matchLocale(navigator.languages.join(','));
  if (preferred === null || preferred === locale) return null;
  const text = copy[preferred];
  const target = localizePath(preferred, splitLocale(pathname, LOCALES).path);
  const lang = LOCALE_META[preferred].htmlLang;
  return (
    <aside
      lang={lang}
      aria-label={text.text}
      className="fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-md animate-slide-up flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-surface-raised p-3 text-sm shadow-lg sm:inset-x-auto sm:left-4"
    >
      <p className="mr-auto">{text.text}</p>
      <a
        href={target}
        hrefLang={lang}
        className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-accent-text hover:bg-accent-subtle"
      >
        {text.action}
      </a>
      <button
        type="button"
        onClick={() => {
          rememberDismissal();
          setHidden(true);
        }}
        className="inline-flex min-h-11 items-center rounded-md px-3 text-fg-muted hover:bg-surface-sunken hover:text-fg"
      >
        {text.dismiss}
      </button>
    </aside>
  );
}
