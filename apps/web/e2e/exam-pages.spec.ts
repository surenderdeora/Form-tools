import type { Locator, Page } from '@playwright/test';
import { inspectImage, type ImageInfo } from '@formtools/tool-engine/image/inspect';
import { violationsOf } from './support/axe';
import { E2E_BASE_URL, E2E_DATA_BASE_URL } from './support/constants';
import { SHOW_PRESETS_TIMEOUT, showFixturePresets } from './support/data-server';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import { downloadFile, fixture, fixtureBytes, RESULT_TIMEOUT, shown } from './support/tool-files';

/**
 * Exam, passport and visa pages (AGENTS.md §5, ADR-0071), on the data server, whose stub API
 * publishes the fixture presets: every requirement and its official source in the server HTML,
 * a tool set up for each file that makes a file meeting it, and a 404 for every other preset
 * address, whether the browser loads it or the app navigates to it.
 */
test.use({ baseURL: E2E_DATA_BASE_URL });

const EXAM = '/exams/example-recruitment-exam';
const PASSPORT = '/passport-visa-photo/example-passport';
const EXAM_H1 = 'Example Recruitment Exam photo, signature and document size';
const EXAM_ANSWER =
  'Photo: JPG, 15–40 KB, 240 × 320 pixels. Signature: JPG, 5–15 KB, 160 × 80 pixels. ' +
  'Document: PDF, up to 300 KB.';

test.beforeAll(async ({ playwright }) => {
  test.setTimeout(SHOW_PRESETS_TIMEOUT);
  const request = await playwright.request.newContext();
  await showFixturePresets(request, [EXAM, `/hi${EXAM}`, PASSPORT, '/exams']);
  await request.dispose();
});

/** The section of one file, named by its heading. */
function file(page: Page, name: string): Locator {
  return page.getByRole('region', { name, exact: true });
}

async function download(page: Page, name: RegExp): Promise<ImageInfo> {
  const made = await downloadFile(page, name);
  const info = inspectImage(made.bytes);
  if (!info.ok) throw info.error;
  return info.value;
}

/** The JSON-LD nodes of a page's server HTML. */
function structuredData(html: string): Record<string, unknown>[] {
  const scripts = html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gsu);
  return [...scripts].flatMap((match) => {
    const graph = (JSON.parse(match[1] ?? '{}') as { '@graph'?: Record<string, unknown>[] })[
      '@graph'
    ];
    return graph ?? [];
  });
}

test('an exam page gives every requirement and its official source in the server HTML', async ({
  request,
}) => {
  const response = await request.get(EXAM);
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('data-page-type="exam"');
  expect(html).toContain(`${EXAM_H1}</h1>`);
  expect(html).toContain(EXAM_ANSWER);
  expect(html).toContain('Requirements set by Example Recruitment Board.');
  expect(html).toContain('href="https://example.org/notices/recruitment"');
  expect(html).toContain('on 1 December 2026.');
  // The exact bytes behind each limit, as the tools count them.
  expect(html).toContain('40 KB (40,000 bytes)');
  expect(html).toContain('15 KB (15,360 bytes)');
  expect(html).toContain('A recent colour photo.');
  expect(html).toContain('The signature is in pencil.');
  expect(html).toContain('Can the photo be black and white?');
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/exams\/example-recruitment-exam"/u);
  const types = structuredData(html).map((node) => node['@type']);
  expect(types).toEqual(expect.arrayContaining(['BreadcrumbList', 'FAQPage']));
});

test('each file of an exam is made by a tool set up from its requirements', async ({
  page,
  browserErrors,
}) => {
  await page.goto(EXAM);
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EXAM_H1);
  // The page names the exam, so its tools have no picker, and the address stays the page's.
  await expect(page.getByRole('combobox', { name: 'Exam or form' })).toHaveCount(0);
  await expect(file(page, 'Photo').getByLabel('Maximum (KB)')).toHaveValue('40');
  await expect(file(page, 'Photo').getByLabel('Width')).toHaveValue('240');
  await expect(file(page, 'Document').getByLabel('Maximum (KB)')).toHaveValue('300');
  await expect(
    file(page, 'Photo').getByRole('link', { name: 'Photo resizer for exam forms' }),
  ).toHaveAttribute('href', '/photo-resizer');

  await file(page, 'Photo').getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  const photo = await download(page, /^Download photo-resizer-240x320-/u);
  expect(photo).toMatchObject({ kind: 'jpeg', width: 240, height: 320 });
  expect(photo.bytes).toBeGreaterThanOrEqual(15 * 1024);
  expect(photo.bytes).toBeLessThanOrEqual(40_000);
  await expect(shown(page, 'Meets JPG · 15–40 KB · 240 × 320 px')).toBeVisible();

  await file(page, 'Signature')
    .getByLabel('Choose a photo')
    .setInputFiles(fixture('signature.jpg'));
  const signature = await download(page, /^Download signature-resizer-160x80-/u);
  expect(signature).toMatchObject({ kind: 'jpeg', width: 160, height: 80 });
  expect(signature.bytes).toBeGreaterThanOrEqual(5 * 1024);
  expect(signature.bytes).toBeLessThanOrEqual(15_000);
  await expect(page).toHaveURL(EXAM);
  expect(browserErrors).toEqual([]);
});

test('a pasted picture reaches only the tool the focus is in', async ({ page, browserErrors }) => {
  await page.goto(EXAM);
  await waitForHydration(page);
  const bytes = [...(await fixtureBytes('signature.jpg'))];
  await file(page, 'Signature').getByLabel('Choose a photo').focus();
  await page.evaluate((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], 'pasted.jpg', { type: 'image/jpeg' }));
    const paste = new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true });
    (document.activeElement ?? document.body).dispatchEvent(paste);
  }, bytes);
  await expect(
    page.getByRole('link', { name: /^Download signature-resizer-160x80-/u }),
  ).toBeVisible({ timeout: RESULT_TIMEOUT });
  await expect(page.getByRole('link', { name: /^Download photo-resizer-/u })).toHaveCount(0);
  await expect(file(page, 'Photo').getByLabel('Choose a photo')).toBeAttached();
  expect(browserErrors).toEqual([]);
});

test('the Hindi exam page shows the Hindi text, and its questions as structured data', async ({
  page,
  request,
}) => {
  const html = await (await request.get(`/hi${EXAM}`)).text();
  const faq = structuredData(html).find((node) => node['@type'] === 'FAQPage');
  expect(JSON.stringify(faq)).toContain('क्या फ़ोटो ब्लैक एंड व्हाइट हो सकती है?');
  await page.goto(`/hi${EXAM}`);
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'उदाहरण भर्ती परीक्षा: फ़ोटो, सिग्नेचर और दस्तावेज़ का साइज़',
  );
  await expect(
    page.getByText(
      'फ़ोटो: JPG, 15–40 KB, 240 × 320 पिक्सेल। सिग्नेचर: JPG, 5–15 KB, 160 × 80 पिक्सेल। ' +
        'दस्तावेज़: PDF, 300 KB तक।',
    ),
  ).toBeVisible();
  await expect(page.getByText('ये शर्तें उदाहरण भर्ती बोर्ड ने तय की हैं।')).toBeVisible();
  await expect(file(page, 'फ़ोटो').getByRole('cell', { name: 'हाल की रंगीन फ़ोटो।' })).toBeVisible();
  await expect(file(page, 'फ़ोटो').getByLabel('अधिकतम (KB)')).toHaveValue('40');
});

test('a passport page makes the exact photo of its rules', async ({ page, browserErrors }) => {
  await page.goto(PASSPORT);
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Example passport photo size');
  await expect(
    page.getByText('Set as the official notice asks, verified on 2 December 2026.'),
  ).toBeVisible();
  // Nothing is shown that the preset does not have.
  await expect(page.getByRole('heading', { name: 'Why uploads get rejected' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Questions people ask' })).toHaveCount(0);
  await file(page, 'Photo').getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  await expect(page.getByText('The photo will be 600 × 600 px.')).toBeVisible();
  const photo = await download(page, /^Download passport-photo-maker-600x600-/u);
  expect(photo).toMatchObject({ kind: 'jpeg', width: 600, height: 600 });
  expect(photo.bytes).toBeLessThanOrEqual(240_000);
  await expect(page).toHaveURL(PASSPORT);
  expect(browserErrors).toEqual([]);
});

test('every other preset address is a 404, without rendering anything', async ({ request }) => {
  for (const { path, lang } of [
    { path: '/exams/no-such-exam', lang: 'en' },
    { path: '/hi/exams/no-such-exam', lang: 'hi' },
    // A preset's page lives under its own hub only.
    { path: '/passport-visa-photo/example-recruitment-exam', lang: 'en' },
    { path: '/exams/example-passport', lang: 'en' },
    // No slug has capitals or a dot, and the first segment must name a locale.
    { path: '/exams/Example-Recruitment-Exam', lang: 'en' },
    { path: '/hi/exams/example-recruitment-exam.png', lang: 'hi' },
    { path: '/zz/exams/example-recruitment-exam.png', lang: 'en' },
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    const html = await response.text();
    expect(html, path).toContain(`<html lang="${lang}"`);
    expect(html, path).toContain('data-page-type="not-found"');
  }
});

test('a preset page is never cached from a guess while the API has not answered', async ({
  request,
}) => {
  // The main server's proxy has never loaded the settings, so it lets the request through, and
  // the page cannot read the presets: it fails without being cached, and renders once the API
  // answers (ADR-0071). An address no preset can have is still a 404.
  const failed = await request.get(`${E2E_BASE_URL}${EXAM}`);
  expect(failed.status()).toBe(500);
  expect(failed.headers()['cache-control']).toContain('no-store');
  expect((await request.get(`${E2E_BASE_URL}/exams/x.png`)).status()).toBe(404);
});

test('the app navigates to a preset page, and to the 404 page of one that is gone', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/exams');
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Example Recruitment Exam', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EXAM_H1);
  await expect(page).toHaveURL(EXAM);

  // A link to a preset archived since the page was made: the 404 page, without a redirect loop.
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/exams/archived-exam')) requests.push(request.url());
  });
  await page.evaluate(() => {
    // Next.js keeps its router on window.next for debugging; a link would use the same call.
    const { next } = window as unknown as { next: { router: { push: (href: string) => void } } };
    next.router.push('/exams/archived-exam');
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page).toHaveURL('/exams/archived-exam');
  await page.waitForLoadState('networkidle');
  expect(requests.length).toBeLessThanOrEqual(3);
  expect(browserErrors).toEqual([]);
});

test('an exam page with a result meets WCAG 2.2 AA', async ({ page }) => {
  await page.goto(EXAM);
  await waitForHydration(page);
  await file(page, 'Photo').getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  await expect(page.getByRole('link', { name: /^Download photo-resizer-240x320-/u })).toBeVisible({
    timeout: RESULT_TIMEOUT,
  });
  expect(await violationsOf(page)).toEqual([]);
});
