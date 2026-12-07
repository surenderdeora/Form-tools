/**
 * The full web environment, secrets included (server-only). instrumentation.ts validates it when
 * the server starts and exits with a clear message when something is missing; `next build`
 * needs none of it (see env.ts).
 */
import { loadEnvOrExit, webEnvSchema, type WebEnv } from '@formtools/config/env';
import { isBuildPhase } from './env';

let cached: WebEnv | undefined;

export function serverEnv(): WebEnv {
  cached ??= loadEnvOrExit(webEnvSchema, 'web');
  return cached;
}

/** Called once at server start (never during `next build`). */
export function validateServerEnv(): void {
  if (!isBuildPhase()) serverEnv();
}
