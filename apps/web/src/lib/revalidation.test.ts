import { describe, expect, it, vi } from 'vitest';
import { HEADER_NAMES } from '@formtools/shared/constants';
import { signRevalidation, type PublicDataTag } from '@formtools/shared/revalidation';
import { handleRevalidation, type RevalidationDeps } from './revalidation';

const SECRET = 'web-revalidation-secret-with-enough-length';
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);

function deps() {
  const tags: PublicDataTag[][] = [];
  const allPages = vi.fn();
  const value: RevalidationDeps = {
    secret: SECRET,
    revalidateTags: (list) => tags.push([...list]),
    revalidateAllPages: allPages,
    requestId: () => 'req-1',
    now: () => NOW,
  };
  return { value, tags, allPages };
}

async function signedRequest(body: string, secret = SECRET): Promise<Request> {
  const signed = await signRevalidation(secret, body, NOW);
  return new Request('http://web/api/internal/revalidate', {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/json',
      [HEADER_NAMES.revalidateTimestamp]: signed.timestamp,
      [HEADER_NAMES.revalidateSignature]: signed.signature,
    },
  });
}

describe('handleRevalidation', () => {
  it('revalidates the requested tags and every page for a valid signature', async () => {
    const { value, tags, allPages } = deps();
    const response = await handleRevalidation(
      await signedRequest(JSON.stringify({ tags: ['settings', 'presets'] })),
      value,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      revalidated: true,
      tags: ['settings', 'presets'],
    });
    expect(tags).toEqual([['settings', 'presets']]);
    expect(allPages).toHaveBeenCalledOnce();
  });

  it('rejects unsigned and wrongly signed requests without revalidating', async () => {
    const { value, tags, allPages } = deps();
    const unsigned = new Request('http://web/x', { method: 'POST', body: '{"tags":[]}' });
    const wrong = await signedRequest(JSON.stringify({ tags: ['settings'] }), `${SECRET}-other`);
    for (const request of [unsigned, wrong]) {
      const response = await handleRevalidation(request, value);
      expect(response.status).toBe(401);
      expect(response.headers.get('content-type')).toBe('application/problem+json');
      await expect(response.json()).resolves.toMatchObject({
        code: 'UNAUTHENTICATED',
        requestId: 'req-1',
      });
    }
    expect(tags).toEqual([]);
    expect(allPages).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON and unknown tags', async () => {
    const { value } = deps();
    const notJson = await handleRevalidation(await signedRequest('not json'), value);
    expect(notJson.status).toBe(400);
    const unknownTag = await handleRevalidation(
      await signedRequest(JSON.stringify({ tags: ['users'] })),
      value,
    );
    expect(unknownTag.status).toBe(400);
    await expect(unknownTag.json()).resolves.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('refuses oversized bodies before verifying them', async () => {
    const { value } = deps();
    const big = 'x'.repeat(5000);
    const declared = new Request('http://web/x', {
      method: 'POST',
      body: big,
      headers: { 'content-length': String(big.length) },
    });
    expect((await handleRevalidation(declared, value)).status).toBe(413);
    const undeclared = await signedRequest(big);
    undeclared.headers.delete('content-length');
    expect((await handleRevalidation(undeclared, value)).status).toBe(413);
  });
});
