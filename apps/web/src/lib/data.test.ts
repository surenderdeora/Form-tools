/**
 * Environment and API reads. Each test imports the modules afresh (they cache per process) with
 * a controlled environment and a stubbed `fetch`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultPublicSettings } from '@formtools/shared/schemas/settings';

const VALID_RUNTIME_ENV = {
  NEXT_PHASE: '',
  NODE_ENV: 'production',
  LOG_LEVEL: 'silent',
  SITE_URL: 'https://example.org',
  API_INTERNAL_URL: 'http://api:4000',
  ADMIN_PATH: 'console-7f3a9c2e5b1d',
  REVALIDATE_SECRET: 'a-revalidation-secret-of-at-least-32-chars',
} as const;

function stubEnv(values: Readonly<Record<string, string>>): void {
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
}

function buildPhase(): void {
  stubEnv({ NEXT_PHASE: 'phase-production-build', LOG_LEVEL: 'silent', SITE_URL: '' });
  vi.stubEnv('API_INTERNAL_URL', '');
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('env', () => {
  it('detects the next build phase', async () => {
    const { isBuildPhase } = await import('./env');
    expect(isBuildPhase({ NEXT_PHASE: 'phase-production-build' })).toBe(true);
    expect(isBuildPhase({ NEXT_PHASE: 'phase-production-server' })).toBe(false);
    expect(isBuildPhase({})).toBe(false);
  });

  it('fills unset or blank render values with local defaults during the build', async () => {
    const { BUILD_DEFAULTS, buildTimeEnv } = await import('./env');
    expect(buildTimeEnv({ SITE_URL: '  ' })).toMatchObject({
      SITE_URL: BUILD_DEFAULTS.SITE_URL,
      API_INTERNAL_URL: BUILD_DEFAULTS.API_INTERNAL_URL,
      APP_VERSION: 'dev',
    });
    expect(buildTimeEnv({ SITE_URL: 'https://example.org/' }).SITE_URL).toBe('https://example.org');
    expect(() => buildTimeEnv({ SITE_URL: 'https://example.org/path' })).toThrow(/SITE_URL/);
  });

  it('uses build defaults while building and strict values at runtime', async () => {
    buildPhase();
    const building = await import('./env');
    expect(building.renderEnv().SITE_URL).toBe(building.BUILD_DEFAULTS.SITE_URL);
    expect(building.renderEnv()).toBe(building.renderEnv());

    vi.resetModules();
    vi.unstubAllEnvs();
    stubEnv({ NEXT_PHASE: '', SITE_URL: '', API_INTERNAL_URL: '' });
    const running = await import('./env');
    expect(() => running.renderEnv()).toThrow(/SITE_URL: is required but not set/);
  });

  it('validates the full server environment at startup, never during the build', async () => {
    buildPhase();
    const exit = vi.spyOn(process, 'exit');
    const building = await import('./server-env');
    building.validateServerEnv();
    expect(exit).not.toHaveBeenCalled();

    vi.resetModules();
    stubEnv(VALID_RUNTIME_ENV);
    const running = await import('./server-env');
    running.validateServerEnv();
    expect(running.serverEnv()).toMatchObject({
      ADMIN_PATH: VALID_RUNTIME_ENV.ADMIN_PATH,
      SITE_URL: VALID_RUNTIME_ENV.SITE_URL,
    });
    expect(running.serverEnv()).toBe(running.serverEnv());
    exit.mockRestore();
  });

  it('creates one logger per process', async () => {
    buildPhase();
    const { log } = await import('./log');
    expect(log()).toBe(log());
    expect(log().level).toBe('silent');
  });
});

describe('fetchPublic', () => {
  it('reads through the Next.js data cache under the endpoint tag', async () => {
    stubEnv(VALID_RUNTIME_ENV);
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(defaultPublicSettings())));
    vi.stubGlobal('fetch', fetchMock);
    const { getPublicSettings } = await import('./settings');
    const { DATA_REVALIDATE_SECONDS } = await import('./api');
    await expect(getPublicSettings()).resolves.toEqual(defaultPublicSettings());
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api:4000/v1/public/settings',
      expect.objectContaining({
        cache: 'force-cache',
        next: { revalidate: DATA_REVALIDATE_SECONDS, tags: ['settings'] },
      }),
    );
  });

  it('throws at runtime so ISR keeps the last good page', async () => {
    stubEnv(VALID_RUNTIME_ENV);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({ unexpected: true }))),
    );
    const { getPublicSettings } = await import('./settings');
    // Modules are re-imported per test, so match the error code rather than the class.
    await expect(getPublicSettings()).rejects.toMatchObject({
      name: 'AppError',
      code: 'UPSTREAM_FAILED',
    });
  });

  it('falls back to neutral defaults in development, where there is no ISR page to keep', async () => {
    stubEnv({ ...VALID_RUNTIME_ENV, NODE_ENV: 'development' });
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('fetch failed')));
    vi.stubGlobal('fetch', fetchMock);
    const { getPublicSettings } = await import('./settings');
    const { getPublishedPresets } = await import('./presets');
    await expect(getPublicSettings()).resolves.toEqual(defaultPublicSettings());
    await expect(getPublishedPresets()).resolves.toEqual([]);
    // Unlike the build, every endpoint is still asked, so pages pick up the API once it starts.
    const urls = fetchMock.mock.calls.map((call: unknown[]) => String(call[0]));
    expect(urls).toContain('http://api:4000/v1/public/settings');
    expect(urls).toContain('http://api:4000/v1/public/presets');
  });

  it('falls back to neutral defaults during the build and stops calling a missing API', async () => {
    buildPhase();
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('fetch failed')));
    vi.stubGlobal('fetch', fetchMock);
    const { getPublicSettings } = await import('./settings');
    const { getPublishedPresets } = await import('./presets');
    await expect(getPublicSettings()).resolves.toEqual(defaultPublicSettings());
    await expect(getPublishedPresets()).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('filters published presets by kind', async () => {
    stubEnv(VALID_RUNTIME_ENV);
    const preset = (slug: string, kind: 'exam' | 'passport') => ({
      slug,
      kind,
      country: kind === 'passport' ? 'IN' : null,
      name: { en: slug },
      conductingBody: { en: 'Example board' },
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
      sourceUrl: 'https://example.org/notice.pdf',
      sourceTitle: 'Notice',
      verifiedOn: '2026-12-01',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({ presets: [preset('exam-a', 'exam'), preset('india', 'passport')] }),
        ),
      ),
    );
    const { publishedPresetsOf } = await import('./presets');
    const exams = await publishedPresetsOf(['exam']);
    expect(exams.map((item) => item.slug)).toEqual(['exam-a']);
  });
});

describe('page context', () => {
  it('narrows the locale param and 404s anything else', async () => {
    const { resolveLocale } = await import('./page');
    await expect(resolveLocale(Promise.resolve({ locale: 'hi' }))).resolves.toBe('hi');
    await expect(resolveLocale(Promise.resolve({ locale: 'fr' }))).rejects.toThrow();
  });

  it('combines settings, the site URL and tool visibility from the published presets', async () => {
    stubEnv(VALID_RUNTIME_ENV);
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({
            ...defaultPublicSettings(),
            publishedPresets: [{ kind: 'visa', slug: 'example-visa' }],
          }),
        ),
      ),
    );
    const { getPageContext } = await import('./page');
    await expect(getPageContext()).resolves.toMatchObject({
      siteUrl: 'https://example.org',
      visibility: { hasPublishedPassportPresets: true },
    });
  });
});

describe('proxy settings', () => {
  it('loads maintenance mode, the IndexNow key and the preset pages from the settings', async () => {
    stubEnv(VALID_RUNTIME_ENV);
    const base = defaultPublicSettings();
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({
            ...base,
            maintenance: { enabled: true, retryAfterSeconds: 900 },
            seo: { ...base.seo, indexNowKey: 'key-1234abcd' },
            publishedPresets: [
              { kind: 'exam', slug: 'ssc-cgl' },
              { kind: 'visa', slug: 'schengen' },
            ],
          }),
        ),
      ),
    );
    const { proxySettings } = await import('./proxy-settings');
    await expect(proxySettings.get()).resolves.toEqual({
      maintenance: { enabled: true, retryAfterSeconds: 900 },
      indexNowKey: 'key-1234abcd',
      presetPages: new Set(['/exams/ssc-cgl', '/passport-visa-photo/schengen']),
    });
  });
});
