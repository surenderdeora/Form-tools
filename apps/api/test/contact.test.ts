import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { contactMessages, integrationSecrets, settings } from '@formtools/db/schema';
import { API_ROUTES } from '@formtools/shared/routes';
import { INTEGRATION_SECRET_NAMES } from '@formtools/shared/schemas/settings';
import { createTestApp, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  await t.database.db.delete(contactMessages);
  await t.database.db.delete(integrationSecrets);
  await t.database.db.update(settings).set({ value: {} }).where(eq(settings.key, 'integrations'));
  await t.database.db.update(settings).set({ value: {} }).where(eq(settings.key, 'general'));
  t.cacheClient.entries.clear();
  t.turnstile.calls.length = 0;
  t.turnstile.next = { success: true, errorCodes: [], hostname: 'forms.example' };
});

/** Each test uses its own visitor identity so per-visitor limits never interfere. */
let visitor = 0;
function post(app: TestApp['app'], body: object, ip = `198.51.100.${String(++visitor)}`) {
  return request(app)
    .post(API_ROUTES.contact)
    .set('CF-Connecting-IP', ip)
    .set('CF-IPCountry', 'IN')
    .send(body);
}

const message = {
  name: 'Ravi Kumar',
  email: 'ravi@example.com',
  category: 'tool-problem',
  message: 'The signature resizer says my file is too small. What should I do?',
  locale: 'hi',
};

async function configureTurnstile(): Promise<void> {
  const name = INTEGRATION_SECRET_NAMES.turnstileSecretKey;
  await t.database.db
    .update(settings)
    .set({ value: { turnstile: { siteKey: '1x00000000000000000000AA' } } })
    .where(eq(settings.key, 'integrations'));
  await t.database.db.insert(integrationSecrets).values({
    name,
    keyId: t.secretBox.activeKeyId,
    ciphertext: t.secretBox.encrypt('turnstile-secret', name),
  });
}

describe('POST /v1/contact', () => {
  it('stores the message with country but without any IP address', async () => {
    const response = await post(t.app, message);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
    const rows = await t.database.db.select().from(contactMessages);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: 'Ravi Kumar',
      category: 'tool-problem',
      privacyRequestType: null,
      locale: 'hi',
      country: 'IN',
      status: 'NEW',
    });
    expect(JSON.stringify(rows)).not.toContain('198.51.100.');
  });

  it('stores privacy requests with their type', async () => {
    const response = await post(t.app, {
      ...message,
      category: 'privacy-request',
      privacyRequestType: 'delete',
    });
    expect(response.status).toBe(201);
    const [row] = await t.database.db.select().from(contactMessages);
    expect(row?.privacyRequestType).toBe('delete');
  });

  it('accepts a filled honeypot like any message but discards it', async () => {
    const response = await post(t.app, { ...message, website: 'https://spam.example' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
    expect(await t.database.db.select().from(contactMessages)).toEqual([]);
  });

  it('is unavailable when the contact form feature is switched off', async () => {
    await t.database.db
      .update(settings)
      .set({ value: { features: { contactForm: false } } })
      .where(eq(settings.key, 'general'));
    const response = await post(t.app, message);
    expect(response.status).toBe(404);
    expect(await t.database.db.select().from(contactMessages)).toEqual([]);
  });

  describe('with Turnstile configured', () => {
    it('requires a token', async () => {
      await configureTurnstile();
      const response = await post(t.app, message);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: 'TURNSTILE_FAILED' });
      expect(t.turnstile.calls).toEqual([]);
    });

    it('verifies the token with the decrypted secret and the visitor IP', async () => {
      await configureTurnstile();
      const response = await post(
        t.app,
        { ...message, turnstileToken: 'token-123' },
        '203.0.113.9',
      );
      expect(response.status).toBe(201);
      expect(t.turnstile.calls).toEqual([
        { secret: 'turnstile-secret', token: 'token-123', remoteIp: '203.0.113.9' },
      ]);
    });

    it('rejects tokens Cloudflare refuses, and fails safe when it is unreachable', async () => {
      await configureTurnstile();
      t.turnstile.next = { success: false, errorCodes: ['timeout-or-duplicate'], hostname: null };
      const refused = await post(t.app, { ...message, turnstileToken: 'used' });
      expect(refused.status).toBe(400);
      expect(refused.body).toMatchObject({ code: 'TURNSTILE_FAILED' });

      t.turnstile.next = new Error('network down');
      const unreachable = await post(t.app, { ...message, turnstileToken: 'any' });
      expect(unreachable.status).toBe(400);
      expect(unreachable.body).toMatchObject({ code: 'TURNSTILE_FAILED' });
      expect(await t.database.db.select().from(contactMessages)).toEqual([]);
    });

    it('in production, rejects tokens issued for another hostname', async () => {
      const production = await createTestApp({
        database: t.database,
        env: { NODE_ENV: 'production' },
      });
      await configureTurnstile();
      production.turnstile.next = { success: true, errorCodes: [], hostname: 'phishing.example' };
      const response = await post(production.app, { ...message, turnstileToken: 'token' });
      expect(response.status).toBe(400);
      production.turnstile.next = { success: true, errorCodes: [], hostname: 'forms.example' };
      const accepted = await post(production.app, { ...message, turnstileToken: 'token' });
      expect(accepted.status).toBe(201);
    });
  });

  describe('rate limits (CGNAT-aware)', () => {
    it('limits one visitor to 5 messages an hour with standard headers', async () => {
      const ip = '192.0.2.10';
      for (let index = 0; index < 5; index += 1) {
        expect((await post(t.app, message, ip)).status).toBe(201);
      }
      const limited = await post(t.app, message, ip);
      expect(limited.status).toBe(429);
      expect(limited.body).toMatchObject({ code: 'RATE_LIMITED' });
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
      expect(limited.body).toMatchObject({
        retryAfterSeconds: Number(limited.headers['retry-after']),
      });
      expect(limited.headers.ratelimit).toMatch(/contact-visitor/);
    });

    it('does not lock out other people behind the same carrier address', async () => {
      const ip = '192.0.2.20';
      for (let index = 0; index < 5; index += 1) {
        await post(t.app, message, ip);
      }
      const otherPhone = await request(t.app)
        .post(API_ROUTES.contact)
        .set('CF-Connecting-IP', ip)
        .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14; another phone)')
        .send(message);
      expect(otherPhone.status).toBe(201);
    });

    it('ignores CF-Connecting-IP from untrusted peers', async () => {
      const untrusted = await createTestApp({
        database: t.database,
        env: { TRUST_PROXY: ['10.9.8.7'] },
      });
      // Spoofed addresses all collapse to the real peer (loopback), so the limit still applies.
      for (let index = 0; index < 5; index += 1) {
        await post(untrusted.app, message, `203.0.113.${String(100 + index)}`);
      }
      const limited = await post(untrusted.app, message, '203.0.113.200');
      expect(limited.status).toBe(429);
      const [stored] = await t.database.db.select().from(contactMessages);
      expect(stored?.country).toBeNull();
    });
  });
});
