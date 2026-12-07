'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useLayoutEffect, useSyncExternalStore } from 'react';
import {
  DARK_SCHEME_QUERY,
  isThemePreference,
  resolveTheme,
  THEME_PREFERENCES,
  type ThemePreference,
} from '@/lib/theme';
import { STORAGE_KEYS } from '@/lib/storage-keys';

const CHANGE_EVENT = 'theme-preference-change';

/** Used when storage is blocked (private modes, strict settings): lasts for this page view. */
let memoryPreference: ThemePreference = 'system';

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.theme);
    return isThemePreference(stored) ? stored : memoryPreference;
  } catch {
    return memoryPreference;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function applyTheme(preference: ThemePreference): void {
  const prefersDark = window.matchMedia(DARK_SCHEME_QUERY).matches;
  document.documentElement.setAttribute('data-theme', resolveTheme(preference, prefersDark));
}

function savePreference(preference: ThemePreference): void {
  memoryPreference = preference;
  try {
    localStorage.setItem(STORAGE_KEYS.theme, preference);
  } catch {
    // Storage is blocked: memoryPreference keeps the choice for this page view.
  }
  applyTheme(preference);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

export interface ThemeToggleProps {
  readonly labels: Readonly<Record<ThemePreference | 'label', string>>;
}

/** Cycles System → Light → Dark. The inline head script applies the choice before paint. */
export function ThemeToggle({ labels }: ThemeToggleProps) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'system' as const);

  // Re-apply the stored preference after mount (React resets <html> attributes on the
  // development StrictMode remount) and follow the operating system while it is "system".
  // `preference` only triggers the re-run: during hydration it holds the server snapshot
  // ("system"), and applying that would switch a stored light/dark choice to the OS theme for a
  // frame, starting every colour transition on the page (a theme flash).
  useLayoutEffect(() => {
    const current = readPreference();
    applyTheme(current);
    if (current !== 'system') return undefined;
    const media = window.matchMedia(DARK_SCHEME_QUERY);
    const follow = () => {
      applyTheme('system');
    };
    media.addEventListener('change', follow);
    return () => {
      media.removeEventListener('change', follow);
    };
  }, [preference]);

  const index = THEME_PREFERENCES.indexOf(preference);
  const next = THEME_PREFERENCES[(index + 1) % THEME_PREFERENCES.length] ?? 'system';
  const Icon = ICONS[preference];
  const description = `${labels.label}: ${labels[preference]}`;

  return (
    <button
      type="button"
      onClick={() => {
        savePreference(next);
      }}
      aria-label={description}
      title={description}
      className="inline-flex size-11 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
