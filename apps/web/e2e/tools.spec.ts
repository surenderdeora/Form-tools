import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Download, Locator, Page } from '@playwright/test';
import { inspectImage, type ImageInfo } from '@formtools/tool-engine/image/inspect';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';

/**
 * Tool pages end to end (AGENTS.md §17 P5): a real fixture goes in through the dropzone, the
 * engine processes it in the browser, and the downloaded file is read back and checked.
 */

const FIXTURES = fileURLToPath(new URL('../../../packages/tool-engine/fixtures/', import.meta.url));

function fixture(name: string): string {
  return `${FIXTURES}${name}`;
}

/** Engines differ in speed; a large photo may take a while on a busy test machine. */
const RESULT_TIMEOUT = 45_000;

/** Text on the page itself, not the copy the status line reads out to screen readers. */
function shown(page: Page, text: string | RegExp): Locator {
  return page.getByText(text).and(page.locator(':not([role="status"])'));
}

async function bytesOf(download: Download): Promise<Uint8Array> {
  return new Uint8Array(await readFile(await download.path()));
}

/** Clicks the download link and returns the file's name and what its bytes say. */
async function download(
  page: Page,
  name: RegExp,
): Promise<{ readonly name: string; readonly info: ImageInfo }> {
  const link = page.getByRole('link', { name });
  await expect(link).toBeVisible({ timeout: RESULT_TIMEOUT });
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const info = inspectImage(await bytesOf(file));
  if (!info.ok) throw info.error;
  return { name: file.suggestedFilename(), info: info.value };
}

test.describe('resize image to KB', () => {
  test('makes a photo fit the limit, shows the verdict and downloads the file', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    const result = await download(page, /^Download resize-image-to-kb-/u);
    expect(result.info.kind).toBe('jpeg');
    expect(result.info.bytes).toBeLessThanOrEqual(50_000);
    expect(result.info.hasMetadata).toBe(false);
    expect(result.name).toBe(
      `resize-image-to-kb-${String(result.info.width)}x${String(result.info.height)}-${String(
        Math.ceil(result.info.bytes / 1000),
      )}kb.jpg`,
    );
    await expect(shown(page, 'Meets JPG · ≤ 50 KB')).toBeVisible();
    // The workspace's status line tells screen readers (the toaster is a status region too).
    await expect(
      page.getByRole('status').filter({ hasText: 'photo.jpg is ready. Meets JPG' }),
    ).toHaveCount(1);
    expect(browserErrors).toEqual([]);
  });

  test('mirrors new settings in the address and processes the file again', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    await expect(shown(page, 'Meets JPG · ≤ 50 KB')).toBeVisible({ timeout: RESULT_TIMEOUT });
    await page.getByLabel('Maximum (KB)').fill('20');
    await expect(page).toHaveURL(/\?max=20$/u);
    await expect(shown(page, 'Meets JPG · ≤ 20 KB')).toBeVisible({ timeout: RESULT_TIMEOUT });
    const result = await download(page, /^Download resize-image-to-kb-/u);
    expect(result.info.bytes).toBeLessThanOrEqual(20_000);

    // The settings link opens the same settings.
    await page.goto('/resize-image-to-kb?max=30&w=300');
    await waitForHydration(page);
    await expect(page.getByLabel('Maximum (KB)')).toHaveValue('30');
    await expect(page.getByLabel('Width')).toHaveValue('300');
    expect(browserErrors).toEqual([]);
  });

  test('explains a setting that cannot work and waits until it is fixed', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    const max = page.getByLabel('Maximum (KB)');
    await max.fill('');
    await expect(max).toHaveAttribute('aria-invalid', 'true');
    await expect(shown(page, 'Enter a number.')).toBeVisible();
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    await expect(shown(page, 'Fix the settings marked below to continue.')).toBeVisible();
    await max.fill('40');
    const result = await download(page, /^Download resize-image-to-kb-/u);
    expect(result.info.bytes).toBeLessThanOrEqual(40_000);
    expect(browserErrors).toEqual([]);
  });

  test('says why a file cannot be used', async ({ page, browserErrors }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('random.bin'));
    await expect(shown(page, "This file type isn't supported here. Use JPG, ")).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });
    expect(browserErrors).toEqual([]);
  });
});
