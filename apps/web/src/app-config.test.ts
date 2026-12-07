/**
 * Route segment config must be a literal (Next.js reads it statically), so values that mirror a
 * shared constant are checked here instead.
 */
import { describe, expect, it } from 'vitest';
import { DATA_REVALIDATE_SECONDS } from '@/lib/api';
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
