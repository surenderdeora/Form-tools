import { describe, expect, it } from 'vitest';
import { notFoundRewrites } from './not-found-rewrites';

describe('notFoundRewrites', () => {
  it('serves the prerendered 404 page of the URL locale, defaulting to English', () => {
    expect(notFoundRewrites()).toEqual([
      { source: '/:locale(en|hi)/:path*', destination: '/:locale/page-not-found' },
      { source: '/:path*', destination: '/en/page-not-found' },
    ]);
  });
});
