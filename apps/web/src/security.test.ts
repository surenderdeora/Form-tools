/**
 * Static security rules for the web app (AGENTS.md §14, ADR-0016, ADR-0034):
 * - raw HTML is injected only by the JSON-LD and vetted inline-script components;
 * - the only inline script on public pages is the constant, dependency-free theme script;
 * - public pages never read cookies or request headers, so they stay static and cacheable.
 */
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { THEME_SCRIPT } from '@/lib/theme';
import { sourceFiles } from '@/test/source-files';

/** Files allowed to use dangerouslySetInnerHTML, and why. */
const RAW_HTML_ALLOWED: Readonly<Record<string, string>> = {
  'components/json-ld.tsx': 'serializeJsonLd escapes <, > and &',
  'components/inline-script.tsx': 'renders vetted constant code only (checked below)',
};

describe('security rules', () => {
  const files = sourceFiles();

  it('injects raw HTML only from the vetted components', () => {
    const users = files
      .filter((file) => file.text.includes('dangerouslySetInnerHTML'))
      .map((file) => file.path);
    expect(users.sort()).toEqual(Object.keys(RAW_HTML_ALLOWED).sort());
  });

  it('renders InlineScript only with the theme script', () => {
    const usages = files.flatMap((file) =>
      [...file.text.matchAll(/<InlineScript\b([^>]*)\/>/g)].map((match) => ({
        path: file.path,
        props: (match[1] ?? '').trim(),
      })),
    );
    expect(usages.length).toBeGreaterThan(0);
    for (const usage of usages) {
      expect(usage.props, usage.path).toBe('code={THEME_SCRIPT}');
    }
  });

  it('keeps the theme script tiny, constant and ES5', () => {
    expect(THEME_SCRIPT.length).toBeLessThan(400);
    expect(THEME_SCRIPT).not.toMatch(/=>|`|\blet\b|\bconst\b|\bclass\b/);
    // Compiles (without running) as a classic script.
    expect(() => new Script(THEME_SCRIPT)).not.toThrow();
  });

  it('never reads cookies or request headers on public pages', () => {
    const publicFiles = files.filter(
      (file) =>
        file.path.startsWith('app/[locale]/') ||
        file.path.startsWith('components/') ||
        file.path.startsWith('lib/'),
    );
    for (const file of publicFiles) {
      expect(file.text, file.path).not.toMatch(/from 'next\/headers'/);
    }
  });
});
