/**
 * Values that must be literals (route segment config, read statically by Next.js) or live outside
 * src (the browser-test settings) are checked against the shared constants they mirror.
 */
import { describe, expect, it } from 'vitest';
import { E2E_BASE_URL } from '../e2e/support/constants';
import { DATA_REVALIDATE_SECONDS } from '@/lib/api';
import { BUILD_DEFAULTS } from '@/lib/env';
import { sourceFiles } from '@/test/source-files';

describe('route segment config', () => {
  it('revalidates pages on the same schedule as the public data they render', () => {
    const declarations = sourceFiles().flatMap((file) => {
      const match = /export const revalidate = (\d+);/.exec(file.text);
      return match?.[1] === undefined ? [] : [{ path: file.path, seconds: Number(match[1]) }];
    });
    expect(declarations.map((declaration) => declaration.path)).toContain(
      'app/[locale]/layout.tsx',
    );
    for (const declaration of declarations) {
      expect(declaration, declaration.path).toMatchObject({ seconds: DATA_REVALIDATE_SECONDS });
    }
  });
});

describe('params rendered on demand (ADR-0032, ADR-0071)', () => {
  /** The pages of published presets, which render on their first visit. */
  const PRESET_PAGES = [
    'app/[locale]/exams/[slug]/page.tsx',
    'app/[locale]/passport-visa-photo/[slug]/page.tsx',
  ];
  const routeFiles = sourceFiles().filter((file) => file.path.startsWith('app/[locale]/'));

  it('are allowed on preset pages only, so any other unknown param is a 404', () => {
    const pages = routeFiles.filter((file) => file.path.endsWith('/page.tsx'));
    expect(pages.map((page) => page.path)).toEqual(expect.arrayContaining(PRESET_PAGES));
    for (const page of pages) {
      const allowed = PRESET_PAGES.includes(page.path);
      expect(page.text, page.path).toContain(`export const dynamicParams = ${String(allowed)};`);
    }
  });

  it('are left to the pages by every layout, as one would forbid them on every page below it', () => {
    for (const layout of routeFiles.filter((file) => file.path.endsWith('/layout.tsx'))) {
      expect(layout.text, layout.path).not.toContain('export const dynamicParams');
    }
  });
});

describe('browser tests', () => {
  it('serve the build on the origin its pages were prerendered for', () => {
    expect(E2E_BASE_URL).toBe(BUILD_DEFAULTS.SITE_URL);
  });
});
