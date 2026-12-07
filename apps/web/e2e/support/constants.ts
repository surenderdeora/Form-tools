/**
 * The production build is served on the origin its pages were prerendered for: `next build`
 * without a SITE_URL uses http://localhost:3000 (BUILD_DEFAULTS in src/lib/env.ts), so canonical
 * and hreflang URLs in the HTML match the server under test.
 */
export const E2E_PORT = 3000;
export const E2E_BASE_URL = `http://localhost:${String(E2E_PORT)}`;
