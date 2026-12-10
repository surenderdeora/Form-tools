/**
 * The production build is served on the origin its pages were prerendered for: `next build`
 * without a SITE_URL uses http://localhost:3000 (BUILD_DEFAULTS in src/lib/env.ts), so canonical
 * and hreflang URLs in the HTML match the server under test.
 */
export const E2E_PORT = 3000;
export const E2E_BASE_URL = `http://localhost:${String(E2E_PORT)}`;

/** The secret admin prefix the server under test gets; it must never appear in public files. */
export const E2E_ADMIN_PATH = 'e2e-admin-area-0123456789';

/**
 * A second server of the same build, run from its own copy (ADR-0071) against a stub API that
 * publishes fixture presets, so preset pages and pickers can be tested while the first server
 * keeps proving that pages work with the API down.
 */
export const E2E_DATA_PORT = 3001;
export const E2E_DATA_BASE_URL = `http://localhost:${String(E2E_DATA_PORT)}`;
/** The copy of the build the data server runs from, beside the original in the standalone output. */
export const E2E_DATA_COPY = 'web-data';
export const E2E_STUB_API_PORT = 4998;
export const E2E_STUB_API_URL = `http://127.0.0.1:${String(E2E_STUB_API_PORT)}`;
/** Signs revalidation requests to the data server, which brings the fixture presets to its pages. */
export const E2E_DATA_REVALIDATE_SECRET = 'e2e-data-server-revalidation-secret-0123456789';
