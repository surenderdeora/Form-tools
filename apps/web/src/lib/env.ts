/**
 * Web environment (AGENTS.md §4). The server validates the full schema at boot
 * (instrumentation.ts) and exits with a clear message when something is missing. Static pages
 * are generated during `next build`, where only the values that end up in HTML are needed: a
 * build without them (CI, a clean clone) uses local defaults, and the post-deploy warmup
 * re-renders every page with the real values (ADR-0009).
 */
import type { z } from 'zod';
import { parseEnv, webEnvSchema } from '@formtools/config/env';

export const BUILD_DEFAULTS = {
  SITE_URL: 'http://localhost:3000',
  API_INTERNAL_URL: 'http://127.0.0.1:4000',
} as const;

/** The subset needed to render pages (no secrets). */
export const renderEnvSchema = webEnvSchema.pick({
  NODE_ENV: true,
  LOG_LEVEL: true,
  APP_VERSION: true,
  SITE_URL: true,
  API_INTERNAL_URL: true,
});
export type RenderEnv = z.output<typeof renderEnvSchema>;

type Source = Readonly<Record<string, string | undefined>>;

export function isBuildPhase(source: Source = process.env): boolean {
  return source.NEXT_PHASE === 'phase-production-build';
}

/** Values available while `next build` runs: real ones when set, local defaults otherwise. */
export function buildTimeEnv(source: Source = process.env): RenderEnv {
  const withDefaults: Record<string, string | undefined> = { ...source };
  for (const [key, value] of Object.entries(BUILD_DEFAULTS)) {
    if (withDefaults[key] === undefined || withDefaults[key].trim() === '') {
      withDefaults[key] = value;
    }
  }
  return parseEnv(renderEnvSchema, 'web', withDefaults);
}

let cached: RenderEnv | undefined;

/** Values used to render pages: strict at runtime, local defaults during the build. */
export function renderEnv(): RenderEnv {
  cached ??= isBuildPhase() ? buildTimeEnv() : parseEnv(renderEnvSchema, 'web');
  return cached;
}
