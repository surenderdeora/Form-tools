import { expect, test } from './support/fixtures';

const NOT_FOUND_CASES = [
  { path: '/no-such-page', lang: 'en', heading: 'Page not found' },
  { path: '/hi/no-such-page/deeper', lang: 'hi', heading: 'पेज नहीं मिला' },
  { path: '/missing-file.png', lang: 'en', heading: 'Page not found' },
  // A hub without tools does not exist until a passport or visa preset is published.
  { path: '/passport-visa-photo', lang: 'en', heading: 'Page not found' },
] as const;

/** The 404 page offers search through the command palette (a plain link to /search without JS). */
const SEARCH_LABEL = { en: 'Search tools', hi: 'टूल खोजें' } as const;

test.describe('404 pages (ADR-0042)', () => {
  for (const { path, lang, heading } of NOT_FOUND_CASES) {
    test(`${path} answers 404 with the localized page in the server HTML`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(404);
      const html = await response.text();
      expect(html).toContain(`<html lang="${lang}"`);
      expect(html).toContain('data-page-type="not-found"');
      expect(html).toContain(heading);
      expect(html).toMatch(/<meta name="robots" content="noindex/);
    });

    test(`${path} keeps the not-found page after hydration`, async ({ page, browserErrors }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(page.locator('[data-page-type="not-found"]')).toHaveCount(1);
      await expect(
        page.getByRole('main').getByRole('link', { name: SEARCH_LABEL[lang] }),
      ).toBeVisible();
      expect(browserErrors).toEqual([]);
    });
  }

  test('hydration keeps the server-rendered 404 page in place (ADR-0046)', async ({
    page,
    browserErrors,
  }) => {
    // Hold the scripts back until the server-rendered heading is in hand, then let React hydrate.
    let releaseScripts = (): void => undefined;
    const scriptsReleased = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route('**/_next/static/**/*.js', async (route) => {
      await scriptsReleased;
      await route.continue();
    });
    await page.goto('/no-such-page', { waitUntil: 'domcontentloaded' });
    const heading = await page
      .getByRole('heading', { level: 1, name: 'Page not found' })
      .elementHandle();
    releaseScripts();
    // Next.js mounts its route announcer once hydration has committed.
    await expect(page.locator('next-route-announcer')).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    // A swapped-in copy would leave the server's heading detached, and taps made meanwhile lost.
    expect(await heading.evaluate((node) => node.isConnected)).toBe(true);
    await expect(page.locator('[data-page-type="not-found"]')).toHaveCount(1);
    expect(browserErrors).toEqual([]);
  });

  test('search on the 404 page opens the command palette', async ({ page, browserErrors }) => {
    await page.goto('/no-such-page');
    await page.waitForLoadState('networkidle');
    await page.getByRole('main').getByRole('link', { name: SEARCH_LABEL.en }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').fill('pdf');
    await expect(dialog.getByRole('option').first()).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
});

test.describe('search page', () => {
  test('lists tools for the query in the address', async ({ page, browserErrors }) => {
    await page.goto('/search?q=photo%20ka%20size%20kam%20karna');
    const results = page.getByRole('region', { name: /Results for/ });
    await expect(results.getByRole('link').first()).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Search tools' })).toHaveValue(
      'photo ka size kam karna',
    );
    expect(browserErrors).toEqual([]);
  });

  test('explains what to try when nothing matches', async ({ page }) => {
    await page.goto('/search?q=zzzzqqq');
    await expect(page.getByText('No tools match “zzzzqqq”.')).toBeVisible();
  });

  test('is not indexed', async ({ request }) => {
    const html = await (await request.get('/hi/search')).text();
    expect(html).toContain('<meta name="robots" content="noindex, follow"/>');
    expect(html).toContain('data-page-type="search"');
  });
});

test.describe('offline page', () => {
  for (const { path, heading, retry } of [
    { path: '/offline', heading: "You're offline", retry: 'Try again' },
    { path: '/hi/offline', heading: 'आप ऑफ़लाइन हैं', retry: 'फिर से कोशिश करें' },
  ] as const) {
    test(`${path} explains the situation and offers a retry`, async ({ page, browserErrors }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expect(page.getByRole('button', { name: retry })).toBeVisible();
      expect(browserErrors).toEqual([]);
    });
  }
});
