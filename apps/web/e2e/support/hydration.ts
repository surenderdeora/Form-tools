import type { Page } from '@playwright/test';

/**
 * Resolves once React has hydrated the page. Next.js mounts its route announcer in an effect of
 * the hydration commit, and browser-only UI of the root layout (such as the language suggestion)
 * renders in that same task, so after this it is in the page.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.locator('next-route-announcer').waitFor({ state: 'attached' });
}
