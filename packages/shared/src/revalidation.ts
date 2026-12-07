/**
 * On-demand revalidation (AGENTS.md §12, ADR-0033). After a settings or content change, the API
 * (and the post-deploy warmup) asks the web app to re-render its static pages. Requests carry an
 * HMAC-SHA256 signature over `${timestamp}.${body}` made with REVALIDATE_SECRET; the web app
 * rejects unsigned, tampered and stale requests. A replay inside the time window is harmless
 * because revalidating is idempotent.
 */
import { z } from 'zod';

/** Next.js data-cache tags, one per public API read (see apps/web/src/lib/api.ts). */
export const PUBLIC_DATA_TAGS = ['settings', 'presets', 'content', 'guides', 'redirects'] as const;
export type PublicDataTag = (typeof PUBLIC_DATA_TAGS)[number];

export const REVALIDATION = {
  /** Largest accepted difference between the signer's clock and the receiver's. */
  maxSkewMs: 5 * 60_000,
  maxBodyBytes: 4096,
} as const;

export const revalidationRequestSchema = z.object({
  /** Data to refetch. Every static page is re-rendered on its next visit either way. */
  tags: z.array(z.enum(PUBLIC_DATA_TAGS)).max(PUBLIC_DATA_TAGS.length),
});
export type RevalidationRequest = z.infer<typeof revalidationRequestSchema>;

export interface RevalidationSignature {
  /** Milliseconds since the Unix epoch, as sent in the timestamp header. */
  readonly timestamp: string;
  /** Lowercase hex HMAC-SHA256. */
  readonly signature: string;
}

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function signRevalidation(
  secret: string,
  body: string,
  now: number = Date.now(),
): Promise<RevalidationSignature> {
  const timestamp = String(Math.trunc(now));
  return { timestamp, signature: await hmacHex(secret, `${timestamp}.${body}`) };
}

export type RevalidationVerdict = 'ok' | 'missing' | 'stale' | 'invalid';

/** Compares two equal-length strings without an early exit (no timing side channel). */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

export async function verifyRevalidation(
  secret: string,
  body: string,
  received: { readonly timestamp: string | null; readonly signature: string | null },
  now: number = Date.now(),
): Promise<RevalidationVerdict> {
  const { timestamp, signature } = received;
  if (timestamp === null || signature === null) return 'missing';
  if (!/^\d{1,16}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) return 'invalid';
  if (Math.abs(now - Number(timestamp)) > REVALIDATION.maxSkewMs) return 'stale';
  const expected = await hmacHex(secret, `${timestamp}.${body}`);
  return constantTimeEqual(expected, signature) ? 'ok' : 'invalid';
}
