import { inspectImage, type ImageInfo } from '@formtools/tool-engine/image/inspect';
import { pixelSize } from '@formtools/tool-engine/pdf/geometry';
import { createPdf, openPdf, savePdf } from '@formtools/tool-engine/pdf/open';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import {
  downloadFile,
  downloadZip,
  fixture,
  fixtureBytes,
  RESULT_TIMEOUT,
  shown,
} from './support/tool-files';

/**
 * PDF tool pages end to end (AGENTS.md §17 P5, ADR-0068): real fixtures go in through the
 * dropzone, the engine makes the files in the browser, and the downloads are read back with
 * pdf-lib (page count and page sizes) or as images (pixels and DPI).
 *
 * multipage.pdf has three pages: A4 upright, US Letter on its side, and A4 turned a quarter. It
 * also carries metadata and an 8 KB stream nothing refers to, which a lossless re-save drops.
 */

const A4 = { width: 595.28, height: 841.89 } as const;
const LETTER_SIDEWAYS = { width: 792, height: 612 } as const;
const MULTIPAGE_BYTES = 11_849;

interface PageSize {
  readonly width: number;
  readonly height: number;
}

/** The pages of a downloaded PDF as they are stored (before any page rotation). */
async function pdfPages(bytes: Uint8Array): Promise<PageSize[]> {
  const opened = await openPdf(bytes, { maxBytes: Number.POSITIVE_INFINITY });
  if (!opened.ok) throw opened.error;
  return opened.value.getPages().map((page) => page.getSize());
}

function expectSize(actual: PageSize | undefined, expected: PageSize): void {
  expect(actual?.width).toBeCloseTo(expected.width, 1);
  expect(actual?.height).toBeCloseTo(expected.height, 1);
}

function imageInfo(bytes: Uint8Array): ImageInfo {
  const info = inspectImage(bytes);
  if (!info.ok) throw info.error;
  return info.value;
}

/** KB as download names state it: rounded up from 1000-byte KB. */
function nameKb(bytes: number): string {
  return String(Math.ceil(bytes / 1000));
}

/** A one-page scan: the fixture photo on an A4 page, about 270 KB. */
async function scannedPdf(): Promise<Buffer> {
  const document = await createPdf();
  const photo = await document.embedJpg(await fixtureBytes('photo.jpg'));
  const page = document.addPage([A4.width, A4.height]);
  const width = A4.width - 72;
  page.drawImage(photo, {
    x: 36,
    y: A4.height - 36 - (width * photo.height) / photo.width,
    width,
    height: (width * photo.height) / photo.width,
  });
  return Buffer.from(await savePdf(document));
}

test.describe('compress PDF', () => {
  test('saves a PDF again without losing anything and keeps its pages', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/compress-pdf');
    await waitForHydration(page);
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
    const result = await downloadFile(page, /^Download compress-pdf-/u);
    expect(result.bytes.length).toBeLessThan(MULTIPAGE_BYTES);
    expect(result.name).toBe(`compress-pdf-${nameKb(result.bytes.length)}kb.pdf`);
    const pages = await pdfPages(result.bytes);
    expect(pages).toHaveLength(3);
    expectSize(pages[1], LETTER_SIDEWAYS);
    await expect(shown(page, 'Meets 3 pages')).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'multipage.pdf is ready. Meets 3 pages' }),
    ).toHaveCount(1);
    expect(browserErrors).toEqual([]);
  });

  test('brings a scan under a size limit by saving its page as a picture', async ({
    page,
    browserErrors,
  }) => {
    // The page is drawn once and saved at up to six sizes: about 12 s in Firefox, and more than
    // the usual 30 s limit when the whole suite runs at once.
    test.slow();
    const scan = await scannedPdf();
    expect(scan.length).toBeGreaterThan(200_000);
    await page.goto('/compress-pdf?mode=target&max=100');
    await waitForHydration(page);
    await expect(page.getByRole('radio', { name: 'Under a size limit' })).toBeChecked();
    await expect(page.getByLabel('Maximum (KB)')).toHaveValue('100');
    await page
      .getByLabel('Choose a PDF')
      .setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: scan });
    const result = await downloadFile(page, /^Download compress-pdf-/u);
    expect(result.bytes.length).toBeLessThanOrEqual(100_000);
    const pages = await pdfPages(result.bytes);
    expect(pages).toHaveLength(1);
    expectSize(pages[0], A4);
    await expect(shown(page, 'Meets ≤ 100 KB · 1 page')).toBeVisible();
    await expect(shown(page, /^Pages as pictures at \d+ DPI$/u)).toBeVisible();
    await expect(
      shown(page, /^To reach the size, the pages were saved as pictures/u),
    ).toBeVisible();
    expect(browserErrors).toEqual([]);
  });

  test('says when a PDF is locked with a password', async ({ page, browserErrors }) => {
    await page.goto('/compress-pdf');
    await waitForHydration(page);
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('encrypted.pdf'));
    await expect(shown(page, /^This PDF is password-protected\./u)).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });
    expect(browserErrors).toEqual([]);
  });
});

test.describe('PDF to JPG', () => {
  test('turns every page into a JPG at the DPI chosen and downloads them as one ZIP', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/pdf-to-jpg');
    await waitForHydration(page);
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
    const second = await downloadFile(page, /^Download pdf-to-jpg-page-2-/u);
    const size = pixelSize(LETTER_SIDEWAYS, 150);
    expect(imageInfo(second.bytes)).toMatchObject({
      kind: 'jpeg',
      ...size,
      density: { x: 150, y: 150 },
      hasMetadata: false,
    });
    expect(second.name).toBe(
      `pdf-to-jpg-page-2-${String(size.width)}x${String(size.height)}-${nameKb(
        second.bytes.length,
      )}kb.jpg`,
    );
    for (const label of ['Page 1', 'Page 2', 'Page 3']) {
      await expect(shown(page, new RegExp(`^${label}$`, 'u'))).toBeVisible();
    }
    await expect(shown(page, '3 pages')).toBeVisible();
    const archive = await downloadZip(page);
    expect(archive.name).toBe('pdf-to-jpg-3-files.zip');
    expect(archive.entries).toHaveLength(3);
    archive.entries.forEach((name, index) => {
      expect(name).toMatch(
        new RegExp(`^pdf-to-jpg-page-${String(index + 1)}-\\d+x\\d+-\\d+kb\\.jpg$`, 'u'),
      );
    });
    expect(browserErrors).toEqual([]);
  });

  test('draws only the pages typed, turned as the PDF shows them', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/pdf-to-jpg?pages=3&dpi=100');
    await waitForHydration(page);
    await expect(page.getByLabel('Pages (optional)')).toHaveValue('3');
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
    const third = await downloadFile(page, /^Download pdf-to-jpg-page-3-/u);
    // A4 turned a quarter is as wide as A4 is tall.
    expect(imageInfo(third.bytes)).toMatchObject({
      kind: 'jpeg',
      ...pixelSize({ width: A4.height, height: A4.width }, 100),
      density: { x: 100, y: 100 },
    });
    await expect(page.getByRole('link', { name: /^Download pdf-to-jpg-page-/u })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Download all (ZIP)' })).toHaveCount(0);
    expect(browserErrors).toEqual([]);
  });
});

test.describe('split PDF', () => {
  test('makes a PDF of each range and names a part of one page after it', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/split-pdf');
    await waitForHydration(page);
    await page.getByLabel('Page ranges').fill('1-2, 3');
    await expect(page).toHaveURL(/\/split-pdf\?pages=1-2%2C(\+|%20)3$/u);
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
    const part = await downloadFile(page, /^Download split-pdf-part-1-/u);
    expect(part.name).toBe(`split-pdf-part-1-${nameKb(part.bytes.length)}kb.pdf`);
    const pages = await pdfPages(part.bytes);
    expect(pages).toHaveLength(2);
    expectSize(pages[0], A4);
    expectSize(pages[1], LETTER_SIDEWAYS);
    const last = await downloadFile(page, /^Download split-pdf-page-3-/u);
    expect(await pdfPages(last.bytes)).toHaveLength(1);
    await expect(shown(page, 'Pages 1–2')).toBeVisible();
    const archive = await downloadZip(page);
    expect(archive.name).toBe('split-pdf-2-files.zip');
    expect(archive.entries).toEqual([part.name, last.name]);
    expect(browserErrors).toEqual([]);
  });

  test('keeps the pages typed, in that order, in one PDF', async ({ page, browserErrors }) => {
    await page.goto('/split-pdf?mode=extract&pages=2,1');
    await waitForHydration(page);
    await expect(page.getByRole('radio', { name: 'Keep only some pages' })).toBeChecked();
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
    const result = await downloadFile(page, /^Download split-pdf-/u);
    expect(result.name).toBe(`split-pdf-${nameKb(result.bytes.length)}kb.pdf`);
    const pages = await pdfPages(result.bytes);
    expect(pages).toHaveLength(2);
    expectSize(pages[0], LETTER_SIDEWAYS);
    expectSize(pages[1], A4);
    await expect(shown(page, 'Pages 2, 1')).toBeVisible();
    expect(browserErrors).toEqual([]);
  });

  test('says where the PDF ends when a page number is past it', async ({ page, browserErrors }) => {
    await page.goto('/split-pdf?mode=each-page');
    await waitForHydration(page);
    await expect(page.getByLabel('Page ranges')).toHaveCount(0);
    await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
    await expect(page.getByRole('link', { name: /^Download split-pdf-page-/u })).toHaveCount(3, {
      timeout: RESULT_TIMEOUT,
    });

    await page.getByText('Each range as a PDF', { exact: true }).click();
    await page.getByLabel('Page ranges').fill('2-5');
    await expect(
      shown(page, 'This PDF ends at page 3. Change the page numbers so that none is above 3.'),
    ).toBeVisible({ timeout: RESULT_TIMEOUT });
    expect(browserErrors).toEqual([]);
  });
});

test.describe('merge PDF', () => {
  test('joins PDFs in the order chosen and makes the file again when it changes', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/merge-pdf');
    await waitForHydration(page);
    await page.getByLabel('Choose PDFs').setInputFiles(fixture('multipage.pdf'));
    await expect(shown(page, 'Add at least one more PDF to merge.')).toBeVisible();
    await page.getByLabel('Add more').setInputFiles(fixture('single.pdf'));
    const merged = await downloadFile(page, /^Download merge-pdf-/u);
    expect(merged.name).toBe(`merge-pdf-${nameKb(merged.bytes.length)}kb.pdf`);
    const pages = await pdfPages(merged.bytes);
    expect(pages).toHaveLength(4);
    expectSize(pages[1], LETTER_SIDEWAYS);
    await expect(shown(page, 'Meets 4 pages')).toBeVisible();
    // Merge has no settings, so there is no settings link to copy.
    await expect(page.getByRole('button', { name: 'Copy settings link' })).toHaveCount(0);

    // The file made in the old order loses its link at once, so the link that comes back is
    // the file made in the new order (merging two small files takes a moment).
    await page.getByRole('button', { name: 'Move single.pdf up' }).click();
    const reordered = await downloadFile(page, /^Download merge-pdf-/u);
    const moved = await pdfPages(reordered.bytes);
    expect(moved).toHaveLength(4);
    expectSize(moved[1], A4);
    expectSize(moved[2], LETTER_SIDEWAYS);

    await page.getByRole('button', { name: 'Remove multipage.pdf' }).click();
    await expect(shown(page, 'Add at least one more PDF to merge.')).toBeVisible();
    await expect(page.getByRole('link', { name: /^Download merge-pdf-/u })).toHaveCount(0);
    expect(browserErrors).toEqual([]);
  });

  test('names the file that cannot be read', async ({ page, browserErrors }) => {
    await page.goto('/merge-pdf');
    await waitForHydration(page);
    await page
      .getByLabel('Choose PDFs')
      .setInputFiles([fixture('single.pdf'), fixture('corrupt.pdf')]);
    await expect(shown(page, "File 2: This PDF is damaged and can't be read.")).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });
    expect(browserErrors).toEqual([]);
  });

  test('works on the Hindi page', async ({ page, browserErrors }) => {
    await page.goto('/hi/merge-pdf');
    await waitForHydration(page);
    await page
      .getByLabel('PDF फ़ाइलें चुनें')
      .setInputFiles([fixture('single.pdf'), fixture('multipage.pdf')]);
    const merged = await downloadFile(page, /^merge-pdf-\d+kb\.pdf डाउनलोड करें$/u);
    expect(await pdfPages(merged.bytes)).toHaveLength(4);
    expect(browserErrors).toEqual([]);
  });
});

test.describe('JPG to PDF', () => {
  test('puts each photo on its own page, turned to fit, in the order chosen', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/jpg-to-pdf');
    await waitForHydration(page);
    // A wide photo gets an A4 page on its side; a square one an upright page.
    await page
      .getByLabel('Choose photos')
      .setInputFiles([fixture('photo.jpg'), fixture('tiny.jpg')]);
    const made = await downloadFile(page, /^Download jpg-to-pdf-/u);
    expect(made.name).toBe(`jpg-to-pdf-${nameKb(made.bytes.length)}kb.pdf`);
    const pages = await pdfPages(made.bytes);
    expect(pages).toHaveLength(2);
    expectSize(pages[0], { width: A4.height, height: A4.width });
    expectSize(pages[1], A4);
    await expect(shown(page, 'Meets 2 pages')).toBeVisible();

    await page.getByRole('button', { name: 'Move tiny.jpg up' }).click();
    const reordered = await downloadFile(page, /^Download jpg-to-pdf-/u);
    const moved = await pdfPages(reordered.bytes);
    expectSize(moved[0], A4);
    expectSize(moved[1], { width: A4.height, height: A4.width });
    expect(browserErrors).toEqual([]);
  });

  test('uses the page size, margin and size limit of a settings link', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/jpg-to-pdf?page=letter&margin=0&max=100');
    await waitForHydration(page);
    await expect(page.getByRole('radio', { name: 'Letter' })).toBeChecked();
    await expect(page.getByLabel('Margin (mm)')).toHaveValue('0');
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    const made = await downloadFile(page, /^Download jpg-to-pdf-/u);
    expect(made.bytes.length).toBeLessThanOrEqual(100_000);
    const pages = await pdfPages(made.bytes);
    expect(pages).toHaveLength(1);
    expectSize(pages[0], LETTER_SIDEWAYS);
    await expect(shown(page, 'Meets ≤ 100 KB · 1 page')).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
});
