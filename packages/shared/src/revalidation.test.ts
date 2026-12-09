import { createHmac } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  REVALIDATION,
  revalidationRequestSchema,
  signRevalidation,
  verifyRevalidation,
} from './revalidation';

const SECRET = 'a-revalidation-secret-of-sufficient-length';
const NOW = Date.UTC(2026, 11, 7, 10, 0, 0);
const BODY = JSON.stringify({ tags: ['settings'] });

describe('revalidation signatures', () => {
  it('matches an independent HMAC-SHA256 implementation', async () => {
    const signed = await signRevalidation(SECRET, BODY, NOW);
    const expected = createHmac('sha256', SECRET).update(`${NOW}.${BODY}`).digest('hex');
    expect(signed).toEqual({ timestamp: String(NOW), signature: expected });
  });

  it('accepts what it signed', async () => {
    const signed = await signRevalidation(SECRET, BODY, NOW);
    await expect(verifyRevalidation(SECRET, BODY, signed, NOW + 1000)).resolves.toBe('ok');
  });

  it('rejects missing headers', async () => {
    await expect(
      verifyRevalidation(SECRET, BODY, { timestamp: null, signature: 'a'.repeat(64) }, NOW),
    ).resolves.toBe('missing');
    await expect(
      verifyRevalidation(SECRET, BODY, { timestamp: String(NOW), signature: null }, NOW),
    ).resolves.toBe('missing');
  });

  it('rejects malformed values before computing anything', async () => {
    await expect(
      verifyRevalidation(SECRET, BODY, { timestamp: 'yesterday', signature: 'a'.repeat(64) }, NOW),
    ).resolves.toBe('invalid');
    await expect(
      verifyRevalidation(SECRET, BODY, { timestamp: String(NOW), signature: 'XYZ' }, NOW),
    ).resolves.toBe('invalid');
  });

  it('rejects requests outside the clock-skew window in both directions', async () => {
    const signed = await signRevalidation(SECRET, BODY, NOW);
    const late = NOW + REVALIDATION.maxSkewMs + 1;
    const early = NOW - REVALIDATION.maxSkewMs - 1;
    await expect(verifyRevalidation(SECRET, BODY, signed, late)).resolves.toBe('stale');
    await expect(verifyRevalidation(SECRET, BODY, signed, early)).resolves.toBe('stale');
    await expect(
      verifyRevalidation(SECRET, BODY, signed, NOW + REVALIDATION.maxSkewMs),
    ).resolves.toBe('ok');
  });

  it('rejects a different secret, body or timestamp', async () => {
    const signed = await signRevalidation(SECRET, BODY, NOW);
    await expect(verifyRevalidation(`${SECRET}x`, BODY, signed, NOW)).resolves.toBe('invalid');
    await expect(verifyRevalidation(SECRET, `${BODY} `, signed, NOW)).resolves.toBe('invalid');
    await expect(
      verifyRevalidation(SECRET, BODY, { ...signed, timestamp: String(NOW + 1) }, NOW),
    ).resolves.toBe('invalid');
  });

  // A hundred HMACs on the thread pool take milliseconds alone, but seconds while every package's
  // tests (three browsers among them) share the CPU; the default 5 s limit then fails at random.
  it('detects any single-character change of the signature', { timeout: 30_000 }, async () => {
    const signed = await signRevalidation(SECRET, BODY, NOW);
    await fc.assert(
      fc.asyncProperty(fc.nat({ max: 63 }), fc.nat({ max: 15 }), async (position, nibble) => {
        const replacement = nibble.toString(16);
        fc.pre(signed.signature[position] !== replacement);
        const tampered =
          signed.signature.slice(0, position) + replacement + signed.signature.slice(position + 1);
        const verdict = await verifyRevalidation(
          SECRET,
          BODY,
          { ...signed, signature: tampered },
          NOW,
        );
        expect(verdict).toBe('invalid');
      }),
      { numRuns: 100 },
    );
  });
});

describe('revalidationRequestSchema', () => {
  it('accepts known tags only', () => {
    expect(revalidationRequestSchema.parse({ tags: ['settings', 'presets'] })).toEqual({
      tags: ['settings', 'presets'],
    });
    expect(revalidationRequestSchema.safeParse({ tags: ['admin'] }).success).toBe(false);
    expect(revalidationRequestSchema.safeParse({}).success).toBe(false);
  });
});
