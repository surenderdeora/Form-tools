import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Download, Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

/**
 * Files in and out of the tool pages: the engine's committed fixtures go in through the
 * dropzone, and the downloads are read back from disk (AGENTS.md §17 P5).
 */

const FIXTURES = fileURLToPath(
  new URL('../../../../packages/tool-engine/fixtures/', import.meta.url),
);

export function fixture(name: string): string {
  return `${FIXTURES}${name}`;
}

export async function fixtureBytes(name: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(fixture(name)));
}

/** Engines differ in speed; a large photo may take a while on a busy test machine. */
export const RESULT_TIMEOUT = 45_000;

/** Text on the page itself, not the copy the status line reads out to screen readers. */
export function shown(page: Page, text: string | RegExp): Locator {
  return page.getByText(text).and(page.locator(':not([role="status"])'));
}

export async function bytesOf(download: Download): Promise<Uint8Array> {
  return new Uint8Array(await readFile(await download.path()));
}

/** Clicks a download link, once the result is there, and returns the file's name and bytes. */
export async function downloadFile(
  page: Page,
  name: RegExp,
): Promise<{ readonly name: string; readonly bytes: Uint8Array }> {
  const link = page.getByRole('link', { name });
  await expect(link).toBeVisible({ timeout: RESULT_TIMEOUT });
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await bytesOf(file) };
}

/** Names of the files in a ZIP archive, read from its central directory. */
export function zipEntryNames(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('Not a ZIP archive');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names: string[] = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('Damaged central directory');
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    names.push(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)));
    at += 46 + nameLength + extraLength + commentLength;
  }
  return names;
}

/** Clicks "Download all (ZIP)" and returns the archive's name and the names of its files. */
export async function downloadZip(
  page: Page,
  label = 'Download all (ZIP)',
): Promise<{ readonly name: string; readonly entries: string[] }> {
  const [archive] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: label }).click(),
  ]);
  return { name: archive.suggestedFilename(), entries: zipEntryNames(await bytesOf(archive)) };
}
