import type { Page } from '@playwright/test';

/**
 * Waits until entrance animations and transitions have finished (endless ones, such as
 * spinners, are ignored), so checks like colour contrast measure the settled page.
 */
export async function waitForAnimations(page: Page): Promise<void> {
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
