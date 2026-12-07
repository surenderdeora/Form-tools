import { describe, expect, it } from 'vitest';
import { COMPILE_HINT, rootMainFiles, withCompileHint } from './compile-hints';

describe('compile hints', () => {
  it('reads the framework chunks from the build manifest', () => {
    expect(
      rootMainFiles({
        pages: { '/_app': [] },
        rootMainFiles: ['static/chunks/0ls-20opuw5qw.js', 'static/chunks/turbopack-27u243.js'],
      }),
    ).toEqual(['static/chunks/0ls-20opuw5qw.js', 'static/chunks/turbopack-27u243.js']);
  });

  it('fails loudly when the manifest changes shape', () => {
    expect(() => rootMainFiles({ rootMainFiles: [] })).toThrow(/ADR-0049/);
    expect(() => rootMainFiles({})).toThrow(/rootMainFiles/);
    expect(() => rootMainFiles({ rootMainFiles: ['../../etc/passwd'] })).toThrow(/ADR-0049/);
    expect(() => rootMainFiles({ rootMainFiles: ['static/css/app.css'] })).toThrow(/ADR-0049/);
  });

  it('puts the hint on the first line exactly once', () => {
    const hinted = withCompileHint('(globalThis.TURBOPACK||=[]).push([]);');
    expect(hinted).toBe(`${COMPILE_HINT}\n(globalThis.TURBOPACK||=[]).push([]);`);
    expect(withCompileHint(hinted)).toBe(hinted);
  });
});
