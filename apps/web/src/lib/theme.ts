/**
 * Light/dark/system theme without a flash (AGENTS.md §6). The preference lives in localStorage
 * only (public pages never read cookies on the server, so they stay static). THEME_SCRIPT runs
 * in <head> before the first paint and sets html[data-theme]; it is the one inline script on
 * public pages (ADR-0034) and must stay dependency-free ES5.
 */
import { STORAGE_KEYS } from './storage-keys';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = Exclude<ThemePreference, 'system'>;

export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return prefersDark ? 'dark' : 'light';
  return preference;
}

export const THEME_SCRIPT =
  '(function(){var d=document.documentElement,p;' +
  `try{p=localStorage.getItem(${JSON.stringify(STORAGE_KEYS.theme)})}catch(e){}` +
  `var t=p==='light'||p==='dark'?p:(window.matchMedia&&window.matchMedia(${JSON.stringify(DARK_SCHEME_QUERY)}).matches?'dark':'light');` +
  "d.setAttribute('data-theme',t)})()";
