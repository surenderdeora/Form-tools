import type { APIRequestContext } from '@playwright/test';
import { HEADER_NAMES } from '@formtools/shared/constants';
import { signRevalidation, type RevalidationRequest } from '@formtools/shared/revalidation';
import { WEB_INTERNAL_ROUTES } from '@formtools/shared/routes';
import { E2E_DATA_BASE_URL, E2E_DATA_REVALIDATE_SECRET } from './constants';
import { expect } from './fixtures';
import { FIXTURE_PRESETS } from './presets';

/** Any fixture preset's slug, which a page names once it shows the fixtures. */
const FIXTURE_SLUGS = new RegExp(FIXTURE_PRESETS.map((preset) => preset.slug).join('|'), 'u');

/** Rendering a page again from the stub API's data takes a while on a busy test machine. */
const RENDER_TIMEOUT = 60_000;

/**
 * The data server (ADR-0071) starts with the pages the build prerendered, which were made without
 * an API and so list no presets. A signed revalidation (ADR-0033), the request the API sends after
 * a change, makes it render them again from the stub API. Each page a test opens is then fetched
 * until it names a fixture preset, so no browser gets a copy from before.
 */
export async function showFixturePresets(
  request: APIRequestContext,
  paths: readonly string[],
): Promise<void> {
  const body = JSON.stringify({ tags: ['settings', 'presets'] } satisfies RevalidationRequest);
  const { timestamp, signature } = await signRevalidation(E2E_DATA_REVALIDATE_SECRET, body);
  const response = await request.post(`${E2E_DATA_BASE_URL}${WEB_INTERNAL_ROUTES.revalidate}`, {
    data: body,
    headers: {
      'content-type': 'application/json',
      [HEADER_NAMES.revalidateTimestamp]: timestamp,
      [HEADER_NAMES.revalidateSignature]: signature,
    },
  });
  expect(response.status()).toBe(200);
  for (const path of paths) {
    await expect
      .poll(async () => (await request.get(`${E2E_DATA_BASE_URL}${path}`)).text(), {
        timeout: RENDER_TIMEOUT,
      })
      .toMatch(FIXTURE_SLUGS);
  }
}

/** Time for `showFixturePresets` in a `beforeAll` hook. */
export const SHOW_PRESETS_TIMEOUT = 2 * RENDER_TIMEOUT;
