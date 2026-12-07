import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from './storage-keys';
import { isThemePreference, resolveTheme, THEME_SCRIPT, type ResolvedTheme } from './theme';

interface Browser {
  stored: string | null;
  storageThrows?: boolean;
  prefersDark: boolean | null;
}

/** Runs the inline script against a minimal fake browser and returns the theme it set. */
function runScript(browser: Browser): string | undefined {
  const attributes = new Map<string, string>();
  const context = {
    document: {
      documentElement: {
        setAttribute: (name: string, value: string) => attributes.set(name, value),
      },
    },
    localStorage: {
      getItem: (key: string) => {
        if (browser.storageThrows === true) throw new Error('SecurityError');
        return key === STORAGE_KEYS.theme ? browser.stored : null;
      },
    },
    window: {
      matchMedia:
        browser.prefersDark === null
          ? undefined
          : (query: string) => ({
              matches: query === '(prefers-color-scheme: dark)' && browser.prefersDark === true,
            }),
    },
  };
  runInNewContext(THEME_SCRIPT, context);
  return attributes.get('data-theme');
}

describe('theme preference', () => {
  it('recognises the three preferences only', () => {
    expect(['system', 'light', 'dark'].every(isThemePreference)).toBe(true);
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it('resolves system from the colour-scheme preference', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('THEME_SCRIPT', () => {
  const cases: [Browser, ResolvedTheme][] = [
    [{ stored: 'dark', prefersDark: false }, 'dark'],
    [{ stored: 'light', prefersDark: true }, 'light'],
    [{ stored: 'system', prefersDark: true }, 'dark'],
    [{ stored: null, prefersDark: true }, 'dark'],
    [{ stored: null, prefersDark: false }, 'light'],
    [{ stored: 'garbage', prefersDark: false }, 'light'],
    [{ stored: null, prefersDark: null }, 'light'],
    [{ stored: 'dark', storageThrows: true, prefersDark: true }, 'dark'],
    [{ stored: 'dark', storageThrows: true, prefersDark: false }, 'light'],
  ];

  it.each(cases)('applies the stored or system theme (%o)', (browser, expected) => {
    expect(runScript(browser)).toBe(expected);
    expect(
      resolveTheme(
        isThemePreference(browser.stored) && browser.storageThrows !== true
          ? browser.stored
          : 'system',
        browser.prefersDark === true,
      ),
    ).toBe(expected);
  });

  it('stays small and free of template or HTML characters', () => {
    expect(THEME_SCRIPT.length).toBeLessThan(400);
    expect(THEME_SCRIPT).not.toMatch(/[<>`]/);
  });
});
