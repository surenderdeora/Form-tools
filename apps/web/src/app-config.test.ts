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

describe('browser tests', () => {
  it('serve the build on the origin its pages were prerendered for', () => {
    expect(E2E_BASE_URL).toBe(BUILD_DEFAULTS.SITE_URL);
  });
});
