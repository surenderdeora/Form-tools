/**
 * Reads public data from the API (ADR-0009: the web app never connects to PostgreSQL or Valkey).
 *
 * Responses are kept in the Next.js data cache under one tag per endpoint (ADR-0033): pages that
 * render at request time (404s) and ISR regenerations reuse the last good response, revalidated
 * hourly or on demand when the admin changes something. A failed refresh keeps the old entry.
 *
 * During `next build` the API usually does not exist: the first failure is remembered for the
 * rest of the build, so every page falls back to neutral defaults without waiting on retries.
 * In production a failure at runtime throws, so ISR keeps serving the last good page instead of
 * caching a degraded one. `next dev` renders every request and has no such page to keep, so there
 * a failure uses the defaults too: the site runs without the API, PostgreSQL or Valkey.
 */
import type { z } from 'zod';
import { toAppError } from '@formtools/shared/errors';
import { createHttpClient, type HttpClient } from '@formtools/shared/http';
import type { PublicDataTag } from '@formtools/shared/revalidation';
import { isBuildPhase, renderEnv } from './env';
import { log } from './log';

/** Longest time public pages show data older than the API's (on-demand revalidation is instant). */
export const DATA_REVALIDATE_SECONDS = 3600;

const clients = new Map<PublicDataTag, HttpClient>();
let unavailableDuringBuild = false;
/** Endpoints already reported as unreachable in development (one warning each, not per request). */
const reportedInDevelopment = new Set<PublicDataTag>();

function clientFor(tag: PublicDataTag): HttpClient {
  let client = clients.get(tag);
  if (client === undefined) {
    client = createHttpClient({
      name: `api:${tag}`,
      baseUrl: renderEnv().API_INTERNAL_URL,
      timeoutMs: 5_000,
      retries: isBuildPhase() ? 0 : 1,
      fetchImpl: (input, init) =>
        fetch(input, {
          ...init,
          cache: 'force-cache',
          next: { revalidate: DATA_REVALIDATE_SECONDS, tags: [tag] },
        }),
    });
    clients.set(tag, client);
  }
  return client;
}

export async function fetchPublic<T>(
  path: string,
  tag: PublicDataTag,
  schema: z.ZodType<T>,
  fallback: () => T,
): Promise<T> {
  if (isBuildPhase() && unavailableDuringBuild) return fallback();
  try {
    return await clientFor(tag).json({ url: path }, schema);
  } catch (error) {
    if (!isBuildPhase()) {
      if (renderEnv().NODE_ENV !== 'development') throw error;
      if (!reportedInDevelopment.has(tag)) {
        reportedInDevelopment.add(tag);
        log().warn(
          { path, code: toAppError(error).code },
          'API not reachable: pages use neutral defaults until it is (start Docker, then pnpm services:up)',
        );
      }
      return fallback();
    }
    if (!unavailableDuringBuild) {
      unavailableDuringBuild = true;
      // Expected in Docker builds (ADR-0009), so one informational line rather than a warning.
      log().info(
        { path, code: toAppError(error).code },
        'API not reachable during the build: pages use neutral defaults until the post-deploy warmup',
      );
    }
    return fallback();
  }
}
