/**
 * Cloudflare Turnstile server-side validation (Siteverify), verified against the official docs
 * on 2026-12-06: POST form/JSON with `secret`, `response` (≤ 2048 chars), optional `remoteip`
 * and `idempotency_key`. Tokens are single-use and valid for 300 seconds; reusing the same
 * idempotency key makes retries safe.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { HttpClient } from '@formtools/shared/http';

export const TURNSTILE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Longest token Cloudflare issues. */
export const TURNSTILE_TOKEN_MAX_LENGTH = 2048;

const siteverifyResponseSchema = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).default([]),
  hostname: z.string().optional(),
});

export interface TurnstileVerification {
  readonly success: boolean;
  readonly errorCodes: readonly string[];
  readonly hostname: string | null;
}

export interface TurnstileClient {
  verify(input: {
    readonly secret: string;
    readonly token: string;
    readonly remoteIp: string | null;
  }): Promise<TurnstileVerification>;
}

export function createTurnstileClient(http: HttpClient): TurnstileClient {
  return {
    async verify({ secret, token, remoteIp }) {
      const form = new URLSearchParams({
        secret,
        response: token,
        idempotency_key: randomUUID(),
      });
      if (remoteIp !== null) form.set('remoteip', remoteIp);
      const result = await http.json(
        { method: 'POST', url: TURNSTILE_SITEVERIFY_URL, body: form, idempotent: true },
        siteverifyResponseSchema,
      );
      return {
        success: result.success,
        errorCodes: result['error-codes'],
        hostname: result.hostname ?? null,
      };
    },
  };
}
