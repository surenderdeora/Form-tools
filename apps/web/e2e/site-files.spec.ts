import type { APIRequestContext } from '@playwright/test';
import { E2E_ADMIN_PATH, E2E_BASE_URL } from './support/constants';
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
  readonly alternates: readonly (readonly [string, string])[];
}

async function sitemapEntries(request: APIRequestContext): Promise<SitemapEntry[]> {
  const xml = await (await request.get('/sitemap.xml')).text();
  return Array.from(xml.matchAll(/<url>([\s\S]*?)<\/url>/g), ([, block = '']) => ({
    loc: /<loc>([^<]+)<\/loc>/.exec(block)?.[1] ?? '',
    alternates: Array.from(
      block.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g),
      ([, lang = '', href = '']) => [lang, href] as const,
    ),
  }));
}

/** Pages that are noindex or do not exist yet must never be offered to crawlers. */
const NEVER_LISTED = ['/search', '/offline', '/page-not-found', '/passport-visa-photo'];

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
    expect(text).toContain(`- [Privacy policy](${E2E_BASE_URL}/privacy)`);
    expect(text).toContain(`(${E2E_BASE_URL}/hi)`);
    for (const path of NEVER_LISTED) expect(text).not.toContain(`${E2E_BASE_URL}${path}`);
    expect(text).not.toContain(E2E_ADMIN_PATH);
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
