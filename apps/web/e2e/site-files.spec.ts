import type { APIRequestContext } from '@playwright/test';
import { getTool, PRESET_PAGE_BY_SLUG } from '@formtools/shared/tools';
import { E2E_ADMIN_PATH, E2E_BASE_URL, E2E_DATA_BASE_URL } from './support/constants';
import { SHOW_PRESETS_TIMEOUT, showFixturePresets } from './support/data-server';
import { expect, test } from './support/fixtures';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Width and height from the IHDR chunk, after checking the PNG signature. */
function pngSize(body: Buffer): { readonly width: number; readonly height: number } {
  expect(body.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(body.toString('latin1', 12, 16)).toBe('IHDR');
  return { width: body.readUInt32BE(16), height: body.readUInt32BE(20) };
}

/** `http://host` and `http://host/` are the same URL; compare them in one form. */
function normalized(url: string): string {
  return new URL(url).href;
}

interface SitemapEntry {
  readonly loc: string;
  readonly lastmod: string | null;
  readonly alternates: readonly (readonly [string, string])[];
}

async function sitemapEntries(
  request: APIRequestContext,
  baseUrl = E2E_BASE_URL,
): Promise<SitemapEntry[]> {
  const xml = await (await request.get(`${baseUrl}/sitemap.xml`)).text();
  return Array.from(xml.matchAll(/<url>([\s\S]*?)<\/url>/g), ([, block = '']) => ({
    loc: /<loc>([^<]+)<\/loc>/.exec(block)?.[1] ?? '',
    lastmod: /<lastmod>([^<]+)<\/lastmod>/.exec(block)?.[1] ?? null,
    alternates: Array.from(
      block.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g),
      ([, lang = '', href = '']) => [lang, href] as const,
    ),
  }));
}

/**
 * Pages that are noindex or do not exist must never be offered to crawlers: with the API down
 * nothing is published, so the passport hub and tool are hidden too.
 */
const NEVER_LISTED = [
  '/search',
  '/offline',
  '/page-not-found',
  '/passport-visa-photo',
  '/passport-photo-maker',
];

test.describe('root files (ADR-0047)', () => {
  test('robots.txt allows the site, keeps crawlers out of the API and search', async ({
    request,
  }) => {
    const response = await request.get('/robots.txt');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api',
        'Disallow: /v1/',
        'Disallow: /search',
        'Disallow: /hi/search',
        '',
        `Sitemap: ${E2E_BASE_URL}/sitemap.xml`,
        '',
      ].join('\n'),
    );
  });

  test('sitemap.xml lists each indexable page once with its language versions', async ({
    request,
  }) => {
    const response = await request.get('/sitemap.xml');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/xml');
    const entries = await sitemapEntries(request);
    const locs = entries.map((entry) => entry.loc);
    expect(locs).toContain(`${E2E_BASE_URL}/`);
    expect(locs).toContain(`${E2E_BASE_URL}/hi/privacy`);
    expect(new Set(locs).size).toBe(locs.length);
    // Tools, ready-made sizes and guides, dated by the day their copy was last reviewed.
    const lastmodOf = (path: string) =>
      entries.find((entry) => entry.loc === `${E2E_BASE_URL}${path}`)?.lastmod;
    expect(lastmodOf('/hi/compress-pdf')).toBe(getTool('compress-pdf').lastReviewed);
    expect(lastmodOf('/resize-image-to-20kb')).toBe(
      PRESET_PAGE_BY_SLUG.get('resize-image-to-20kb')?.lastReviewed,
    );
    expect(lastmodOf('/guides/kb-pixels-and-dpi')).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(lastmodOf('/guides')).toBeNull();
    expect(lastmodOf('/')).toBeNull();
    for (const entry of entries) {
      expect(entry.alternates.map(([lang]) => lang)).toEqual(['en', 'hi', 'x-default']);
      expect(entry.alternates.map(([, href]) => href)).toContain(entry.loc);
      const { pathname } = new URL(entry.loc);
      expect(NEVER_LISTED.filter((path) => pathname.endsWith(path))).toEqual([]);
    }
    const xml = await response.text();
    expect(xml).not.toContain(E2E_ADMIN_PATH);
  });

  test('every sitemap URL is an indexable page with its own canonical, title and description', async ({
    request,
  }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const entries = await sitemapEntries(request);
    for (const { loc, alternates } of entries) {
      const response = await request.get(loc);
      expect(response.status(), loc).toBe(200);
      const html = await response.text();
      const canonical = /<link rel="canonical" href="([^"]+)"\/>/.exec(html)?.[1] ?? '';
      expect(normalized(canonical), loc).toBe(normalized(loc));
      expect(html, loc).not.toMatch(/<meta name="robots" content="noindex/);
      const pageAlternates = Array.from(
        html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"\/>/g),
        ([, lang = '', href = '']) => `${lang} ${normalized(href)}`,
      );
      expect(pageAlternates, loc).toEqual(
        alternates.map(([lang, href]) => `${lang} ${normalized(href)}`),
      );
      titles.add(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
      descriptions.add(/<meta name="description" content="([^"]*)"\/>/.exec(html)?.[1] ?? '');
    }
    expect(titles.size).toBe(entries.length);
    expect(descriptions.size).toBe(entries.length);
  });

  test('ads.txt does not exist until a publisher ID or extra lines are set', async ({
    request,
  }) => {
    const response = await request.get('/ads.txt');
    expect(response.status()).toBe(404);
    expect(response.headers()['content-type']).toBe('text/plain; charset=utf-8');
  });

  test('opensearch.xml offers the site search to browsers', async ({ request, page }) => {
    const response = await request.get('/opensearch.xml');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe(
      'application/opensearchdescription+xml; charset=utf-8',
    );
    const xml = await response.text();
    expect(xml).toContain('<ShortName>Site Name</ShortName>');
    expect(xml).toContain(`template="${E2E_BASE_URL}/search?q={searchTerms}"`);
    await page.goto('/hi');
    await expect(
      page.locator('head link[rel="search"][type="application/opensearchdescription+xml"]'),
    ).toHaveAttribute('href', '/opensearch.xml');
  });

  test('llms.txt lists the indexable pages and nothing else', async ({ request }) => {
    const response = await request.get('/llms.txt');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('text/plain; charset=utf-8');
    const text = await response.text();
    expect(text.startsWith('# Site Name\n\n> Free tools to resize photos')).toBe(true);
    expect(text).toContain(`- [Image tools](${E2E_BASE_URL}/image-tools): `);
    expect(text).toContain('\n## All tools\n');
    expect(text).toContain(`- [Compress PDF](${E2E_BASE_URL}/compress-pdf): `);
    expect(text).toContain(`- [Resize image to 20 KB](${E2E_BASE_URL}/resize-image-to-20kb): `);
    expect(text).toContain(`- [Guides for online form uploads](${E2E_BASE_URL}/guides): `);
    expect(text).toMatch(
      new RegExp(`- \\[[^\\]]+\\]\\(${E2E_BASE_URL}/guides/kb-pixels-and-dpi\\): `, 'u'),
    );
    // Nothing is published while the API is down, so the preset sections are left out.
    expect(text).not.toContain('## Exam forms');
    expect(text).toContain(`- [Privacy policy](${E2E_BASE_URL}/privacy)`);
    expect(text).toContain(`(${E2E_BASE_URL}/hi)`);
    for (const path of NEVER_LISTED) expect(text).not.toContain(`${E2E_BASE_URL}${path}`);
    expect(text).not.toContain(E2E_ADMIN_PATH);
  });
});

test.describe('root files with published presets (ADR-0071)', () => {
  test.use({ baseURL: E2E_DATA_BASE_URL });

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(SHOW_PRESETS_TIMEOUT);
    const request = await playwright.request.newContext();
    await showFixturePresets(request, ['/sitemap.xml', '/llms.txt']);
    await request.dispose();
  });

  test('sitemap.xml lists the published preset pages, dated by their last change', async ({
    request,
  }) => {
    const entries = await sitemapEntries(request, E2E_DATA_BASE_URL);
    const lastmodOf = (path: string) =>
      entries.find((entry) => entry.loc === `${E2E_DATA_BASE_URL}${path}`)?.lastmod;
    expect(lastmodOf('/exams/example-recruitment-exam')).toBe('2026-12-01T00:00:00.000Z');
    expect(lastmodOf('/hi/passport-visa-photo/example-passport')).toBe('2026-12-02T00:00:00.000Z');
    // A published passport preset shows the passport hub and tool.
    expect(lastmodOf('/passport-visa-photo')).toBeNull();
    expect(lastmodOf('/hi/passport-photo-maker')).toBe(
      getTool('passport-photo-maker').lastReviewed,
    );
  });

  test('llms.txt lists each published preset with its requirements', async ({ request }) => {
    const text = await (await request.get('/llms.txt')).text();
    expect(text).toContain(
      '## Exam forms\n\n' +
        `- [Example Recruitment Exam photo, signature and document size](${E2E_DATA_BASE_URL}/exams/example-recruitment-exam): ` +
        'Photo: JPG, 15–40 KB, 240 × 320 pixels. Signature: JPG, 5–15 KB, 160 × 80 pixels. ' +
        'Document: PDF, up to 300 KB.\n',
    );
    expect(text).toContain(`(${E2E_DATA_BASE_URL}/passport-visa-photo/example-passport): `);
    expect(text).toContain(`- [Passport Photo Maker](${E2E_DATA_BASE_URL}/passport-photo-maker): `);
  });
});

test.describe('generated brand images (ADR-0047)', () => {
  for (const { path, width, height } of [
    { path: '/og.png', width: 1200, height: 630 },
    { path: '/icon.png', width: 192, height: 192 },
    { path: '/apple-icon.png', width: 180, height: 180 },
  ]) {
    test(`${path} is a ${String(width)}×${String(height)} PNG`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toBe('image/png');
      expect(pngSize(await response.body())).toEqual({ width, height });
    });
  }

  test('pages link the generated images, and /favicon.ico leads to the icon', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage).toMatch(new RegExp(`^${E2E_BASE_URL}/og\\.png\\?v=`));
    const icon = await page.locator('head link[rel="icon"]').getAttribute('href');
    expect(icon).toMatch(new RegExp(`^${E2E_BASE_URL}/icon\\.png\\?v=`));
    const favicon = await request.get('/favicon.ico', { maxRedirects: 0 });
    expect(favicon.status()).toBe(307);
    expect(favicon.headers().location).toBe(icon);
  });
});
