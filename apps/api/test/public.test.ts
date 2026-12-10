import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { presets, settings, integrationSecrets, type PresetData } from '@formtools/db/schema';
import { CACHE_KEYS } from '@formtools/shared/cache-keys';
import { API_ROUTES } from '@formtools/shared/routes';
import { publicPresetsResponseSchema } from '@formtools/shared/schemas/presets';
import { INTEGRATION_SECRET_NAMES, publicSettingsSchema } from '@formtools/shared/schemas/settings';
import { createTestApp, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(async () => {
  await t.close();
});

beforeEach(() => {
  t.cacheClient.entries.clear();
  t.cacheClient.failing = false;
});

const presetData: PresetData = {
  name: { en: 'Example Board Exam', hi: 'उदाहरण बोर्ड परीक्षा' },
  conductingBody: { en: 'Example Board' },
  specs: [
    {
      kind: 'photo',
      formats: ['jpeg'],
      minKb: 20,
      maxKb: 50,
      widthPx: 200,
      heightPx: 230,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: 'white',
      notes: null,
    },
  ],
  rejectionReasons: [],
  faqs: [],
};

const verified = {
  sourceUrl: 'https://example.gov.in/notice.pdf',
  sourceTitle: 'Official notice',
  verifiedOn: '2026-12-01',
  verifiedBy: 'Editor',
};

describe('health', () => {
  it('reports liveness without touching dependencies', async () => {
    const response = await request(t.app).get(API_ROUTES.healthz);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', version: 'test' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('reports readiness per dependency, including failures and hangs', async () => {
    const ready = await request(t.app).get(API_ROUTES.readyz);
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({ status: 'ready', checks: { database: 'up', valkey: 'up' } });

    const degraded = await createTestApp({
      database: t.database,
      probes: {
        database: () => Promise.reject(new Error('down')),
        valkey: () => new Promise(() => undefined),
      },
    });
    const response = await request(degraded.app).get(API_ROUTES.readyz);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'unavailable',
      checks: { database: 'down', valkey: 'down' },
    });
  });
});

describe('GET /v1/public/settings', () => {
  it('serves neutral defaults before setup, cacheable for a minute', async () => {
    const response = await request(t.app).get(API_ROUTES.publicSettings);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    const body = publicSettingsSchema.parse(response.body);
    expect(body.branding.siteName).toBe('Site Name');
    expect(body.turnstileSiteKey).toBeNull();
    expect(body.publishedPresets).toEqual([]);
  });

  it('never exposes integration secrets or private settings', async () => {
    const response = await request(t.app).get(API_ROUTES.publicSettings);
    const keys = Object.keys(response.body as object).sort();
    expect(keys).toEqual(Object.keys(publicSettingsSchema.shape).sort());
    expect(JSON.stringify(response.body)).not.toMatch(/secret|password|token/i);
  });

  it('serves from the cache until it is invalidated, and survives a cache outage', async () => {
    await request(t.app).get(API_ROUTES.publicSettings);
    expect(t.cacheClient.entries.get(CACHE_KEYS.publicSettings)?.ttl).toBe(300);
    await t.database.db
      .update(settings)
      .set({ value: { siteName: 'Changed In Database' } })
      .where(eq(settings.key, 'branding'));
    const cached = await request(t.app).get(API_ROUTES.publicSettings);
    expect(cached.body).toMatchObject({ branding: { siteName: 'Site Name' } });

    t.cacheClient.entries.clear();
    t.cacheClient.failing = true;
    const uncached = await request(t.app).get(API_ROUTES.publicSettings);
    expect(uncached.status).toBe(200);
    expect(uncached.body).toMatchObject({ branding: { siteName: 'Changed In Database' } });
    await t.database.db.update(settings).set({ value: {} }).where(eq(settings.key, 'branding'));
  });

  it('falls back to defaults for a stored section that no longer validates', async () => {
    await t.database.db
      .update(settings)
      .set({ value: { brandColor: 'not-a-colour' } })
      .where(eq(settings.key, 'branding'));
    const response = await request(t.app).get(API_ROUTES.publicSettings);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ branding: { brandColor: '#0f766e' } });
    expect(
      t.logs.some((line) => line.msg === 'stored settings section is invalid; serving defaults'),
    ).toBe(true);
    await t.database.db.update(settings).set({ value: {} }).where(eq(settings.key, 'branding'));
  });

  it('offers Turnstile only when both the site key and the secret key exist', async () => {
    await t.database.db
      .update(settings)
      .set({ value: { turnstile: { siteKey: '1x00000000000000000000AA' } } })
      .where(eq(settings.key, 'integrations'));
    const withoutSecret = await request(t.app).get(API_ROUTES.publicSettings);
    expect(withoutSecret.body).toMatchObject({ turnstileSiteKey: null });

    const name = INTEGRATION_SECRET_NAMES.turnstileSecretKey;
    const ciphertext = t.secretBox.encrypt('1x0000000000000000000000000000000AA', name);
    await t.database.db
      .insert(integrationSecrets)
      .values({ name, keyId: t.secretBox.activeKeyId, ciphertext });
    t.cacheClient.entries.clear();
    const withSecret = await request(t.app).get(API_ROUTES.publicSettings);
    expect(withSecret.body).toMatchObject({ turnstileSiteKey: '1x00000000000000000000AA' });

    await t.database.db.delete(integrationSecrets);
    await t.database.db.update(settings).set({ value: {} }).where(eq(settings.key, 'integrations'));
  });
});

describe('GET /v1/public/presets', () => {
  it('lists only published presets and hides the verifier', async () => {
    await t.database.db.insert(presets).values([
      { slug: 'draft-exam', kind: 'exam', data: presetData },
      { slug: 'verified-exam', kind: 'exam', data: presetData, status: 'VERIFIED', ...verified },
      {
        slug: 'published-exam',
        kind: 'exam',
        data: presetData,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        ...verified,
      },
    ]);
    const response = await request(t.app).get(API_ROUTES.publicPresets);
    expect(response.status).toBe(200);
    const body = publicPresetsResponseSchema.parse(response.body);
    expect(body.presets.map((preset) => preset.slug)).toEqual(['published-exam']);
    expect(body.presets[0]).toMatchObject({
      sourceUrl: verified.sourceUrl,
      verifiedOn: '2026-12-01',
      name: presetData.name,
    });
    expect(JSON.stringify(response.body)).not.toContain('Editor');
  });

  it('withholds a published preset whose content no longer validates', async () => {
    await t.database.db.insert(presets).values({
      slug: 'broken-exam',
      kind: 'exam',
      data: { ...presetData, specs: [] },
      status: 'PUBLISHED',
      publishedAt: new Date(),
      ...verified,
    });
    const response = await request(t.app).get(API_ROUTES.publicPresets);
    const slugs = publicPresetsResponseSchema.parse(response.body).presets.map((p) => p.slug);
    expect(slugs).not.toContain('broken-exam');
    expect(
      t.logs.some((line) => line.msg === 'published preset failed validation and is withheld'),
    ).toBe(true);
    await t.database.db.delete(presets).where(eq(presets.slug, 'broken-exam'));
  });

  it('lists published presets in the public settings', async () => {
    await t.database.db.insert(presets).values({
      slug: 'in-passport',
      kind: 'passport',
      country: 'IN',
      data: presetData,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      ...verified,
    });
    const response = await request(t.app).get(API_ROUTES.publicSettings);
    // Earlier tests leave published exam presets behind, so only this one is looked for.
    expect(publicSettingsSchema.parse(response.body).publishedPresets).toContainEqual({
      kind: 'passport',
      slug: 'in-passport',
    });
  });

  it('serves from the cache when present', async () => {
    await request(t.app).get(API_ROUTES.publicPresets);
    expect(t.cacheClient.entries.has(CACHE_KEYS.publicPresets)).toBe(true);
    await t.database.db.delete(presets);
    const cached = await request(t.app).get(API_ROUTES.publicPresets);
    expect(publicPresetsResponseSchema.parse(cached.body).presets.length).toBeGreaterThan(0);
  });
});
