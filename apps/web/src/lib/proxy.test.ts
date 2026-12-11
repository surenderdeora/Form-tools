import { describe, expect, it, vi } from 'vitest';
import { escapeHtml, maintenanceCopy, maintenanceHtml } from './maintenance-page';
import { decideProxy, isFilePath } from './proxy-rules';
import {
  createProxySettingsCache,
  PROXY_SETTINGS_TTL_MS,
  type ProxySettings,
} from './proxy-settings';

const NORMAL: ProxySettings = {
  maintenance: { enabled: false, retryAfterSeconds: 1800 },
  indexNowKey: 'a1b2c3d4e5f6a7b8',
  presetPages: new Set(['/exams/ssc-cgl', '/passport-visa-photo/india']),
};
const MAINTENANCE: ProxySettings = {
  maintenance: { enabled: true, retryAfterSeconds: 600 },
  indexNowKey: null,
  presetPages: new Set(),
};

describe('decideProxy', () => {
  it('localizes pages and passes files, API and internal routes through', () => {
    expect(decideProxy('/', NORMAL)).toEqual({ kind: 'localize' });
    expect(decideProxy('/hi/compress-pdf', NORMAL)).toEqual({ kind: 'localize' });
    expect(decideProxy('/exams', NORMAL)).toEqual({ kind: 'localize' });
    for (const path of ['/robots.txt', '/sitemap.xml', '/icon.png', '/e', '/e/ping', '/v1/x']) {
      expect(decideProxy(path, NORMAL)).toEqual({ kind: 'pass' });
    }
    expect(decideProxy('/api/internal/health', NORMAL)).toEqual({ kind: 'pass' });
  });

  it('serves the IndexNow key file only for the configured key', () => {
    expect(decideProxy('/a1b2c3d4e5f6a7b8.txt', NORMAL)).toEqual({
      kind: 'indexnow-key',
      key: 'a1b2c3d4e5f6a7b8',
    });
    expect(decideProxy('/other-key-12345.txt', NORMAL)).toEqual({ kind: 'pass' });
    expect(decideProxy('/a1b2c3d4e5f6a7b8.txt', null)).toEqual({ kind: 'pass' });
  });

  it('answers every page and file with maintenance, in the page locale', () => {
    expect(decideProxy('/hi/merge-pdf', MAINTENANCE)).toEqual({
      kind: 'maintenance',
      locale: 'hi',
      retryAfterSeconds: 600,
    });
    expect(decideProxy('/robots.txt', MAINTENANCE)).toMatchObject({ locale: 'en' });
  });

  it('keeps health checks, revalidation and the API working during maintenance', () => {
    expect(decideProxy('/api/internal/revalidate', MAINTENANCE)).toEqual({ kind: 'pass' });
    expect(decideProxy('/v1/public/settings', MAINTENANCE)).toEqual({ kind: 'pass' });
  });

  it('runs normally when settings were never loaded (fail-open)', () => {
    expect(decideProxy('/', null)).toEqual({ kind: 'localize' });
    // A preset page then says itself whether it exists.
    expect(decideProxy('/exams/any-exam', null)).toEqual({ kind: 'localize' });
  });

  it('lets only published preset pages render, in either locale (ADR-0071)', () => {
    expect(decideProxy('/exams/ssc-cgl', NORMAL)).toEqual({ kind: 'localize' });
    expect(decideProxy('/hi/passport-visa-photo/india', NORMAL)).toEqual({ kind: 'localize' });
    expect(decideProxy('/exams/unknown-exam', NORMAL)).toEqual({ kind: 'not-found', locale: 'en' });
    expect(decideProxy('/hi/exams/unknown-exam', NORMAL)).toEqual({
      kind: 'not-found',
      locale: 'hi',
    });
    // A preset's page lives under its own hub only.
    expect(decideProxy('/passport-visa-photo/ssc-cgl', NORMAL)).toMatchObject({
      kind: 'not-found',
    });
  });

  it('never lets an address that cannot be a preset page reach its route', () => {
    // No slug has a dot or capitals, and a first segment must name a locale; files are passed
    // on to the app, so these would reach the route without the check, loaded settings or not.
    for (const settings of [NORMAL, null]) {
      expect(decideProxy('/hi/exams/x.png', settings)).toEqual({ kind: 'not-found', locale: 'hi' });
      expect(decideProxy('/exams/SSC-CGL', settings)).toMatchObject({ kind: 'not-found' });
      expect(decideProxy('/zz/exams/ssc-cgl.png', settings)).toEqual({
        kind: 'not-found',
        locale: 'en',
      });
    }
    expect(decideProxy('/exams', NORMAL)).toEqual({ kind: 'localize' });
  });

  it('treats only a final segment with an extension as a file', () => {
    expect(isFilePath('/opensearch.xml')).toBe(true);
    expect(isFilePath('/guides/kb-vs-pixels')).toBe(false);
    expect(isFilePath('/v1.2/page')).toBe(false);
  });
});

describe('createProxySettingsCache', () => {
  it('waits for the first load, then serves from memory until the TTL passes', async () => {
    let time = 0;
    const load = vi.fn(() => Promise.resolve(NORMAL));
    const cache = createProxySettingsCache(load, () => time);
    await expect(cache.get()).resolves.toEqual(NORMAL);
    time += PROXY_SETTINGS_TTL_MS - 1;
    await expect(cache.get()).resolves.toEqual(NORMAL);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('refreshes in the background after the TTL and never blocks on it', async () => {
    let time = 0;
    let resolveSecond: (value: ProxySettings) => void = () => undefined;
    const load = vi
      .fn<() => Promise<ProxySettings>>()
      .mockResolvedValueOnce(NORMAL)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );
    const cache = createProxySettingsCache(load, () => time);
    await cache.get();
    time += PROXY_SETTINGS_TTL_MS;
    await expect(cache.get()).resolves.toEqual(NORMAL);
    await expect(cache.get()).resolves.toEqual(NORMAL);
    expect(load).toHaveBeenCalledTimes(2);
    resolveSecond(MAINTENANCE);
    await vi.waitFor(async () => {
      await expect(cache.get()).resolves.toEqual(MAINTENANCE);
    });
  });

  it('keeps the last known value when the API fails, and starts with null', async () => {
    let time = 0;
    const load = vi
      .fn<() => Promise<ProxySettings>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(MAINTENANCE)
      .mockRejectedValue(new Error('down again'));
    const cache = createProxySettingsCache(load, () => time);
    await expect(cache.get()).resolves.toBeNull();
    time += PROXY_SETTINGS_TTL_MS;
    await cache.get();
    await vi.waitFor(async () => {
      await expect(cache.get()).resolves.toEqual(MAINTENANCE);
    });
    time += PROXY_SETTINGS_TTL_MS * 2;
    await cache.get();
    await vi.waitFor(() => {
      expect(load).toHaveBeenCalledTimes(3);
    });
    await expect(cache.get()).resolves.toEqual(MAINTENANCE);
  });
});

describe('maintenance page', () => {
  it('escapes HTML and sets the language', () => {
    const html = maintenanceHtml('hi', { title: 'A <b> & "c"', body: "it's" });
    expect(html).toContain('<html lang="hi" dir="ltr">');
    expect(html).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
    expect(html).toContain('it&#39;s');
    expect(html).not.toContain('<script');
    expect(escapeHtml('plain')).toBe('plain');
  });

  it('uses the generated localized copy', () => {
    expect(maintenanceCopy('en').title).toBe("We'll be back soon");
    expect(maintenanceCopy('hi').title).not.toBe(maintenanceCopy('en').title);
  });
});
