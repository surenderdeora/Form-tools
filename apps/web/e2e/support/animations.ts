import type { Page } from '@playwright/test';
import { waitForHydration } from './hydration';

/**
 * Waits until entrance animations and transitions have finished (endless ones, such as
 * spinners, are ignored), so checks like colour contrast measure the settled page. UI that only
 * the browser renders starts its entrance when hydration commits, which can come after the
 * network is idle on a busy device, so this waits for hydration first.
 */
export async function waitForAnimations(page: Page): Promise<void> {
  await waitForHydration(page);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== 'running' ||
          animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );
}
