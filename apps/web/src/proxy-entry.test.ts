import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGINE_ASSET_PATHS } from './lib/engine-assets';
import type { ProxySettings } from './lib/proxy-settings';

const settings = vi.hoisted(() => ({ current: null as ProxySettings | null }));
vi.mock('./lib/proxy-settings', () => ({
  proxySettings: { get: () => Promise.resolve(settings.current) },
}));

const { config, proxy } = await import('./proxy');

async function run(path: string): Promise<Response> {
  return proxy(new NextRequest(new URL(path, 'http://localhost:3000')));
}

/** Path of the internal rewrite target, or null when the request was not rewritten. */
function rewrittenPath(response: Response): string | null {
  const target = response.headers.get('x-middleware-rewrite');
  return target === null ? null : new URL(target).pathname;
}

describe('proxy (next-intl locale routing, ADR-0008)', () => {
  beforeEach(() => {
    settings.current = null;
  });

  it('serves English pages without a prefix by rewriting to the internal locale segment', async () => {
    for (const [path, internal] of [
      ['/', '/en'],
      ['/image-tools', '/en/image-tools'],
      ['/exams', '/en/exams'],
    ] as const) {
      const response = await run(path);
      expect(response.status).toBe(200);
      expect(response.headers.get('location')).toBeNull();
      expect(rewrittenPath(response)).toBe(internal);
    }
  });

  it('redirects an explicit default-locale prefix to the unprefixed URL', async () => {
    const response = await run('/en/image-tools');
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location') ?? '').pathname).toBe('/image-tools');
  });

  it('serves Hindi pages as they are, without redirects or language detection', async () => {
    const response = await run('/hi/exams');
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(rewrittenPath(response)).toBeNull();
    const detected = await proxy(
      new NextRequest(new URL('/exams', 'http://localhost:3000'), {
        headers: { 'accept-language': 'hi-IN,hi;q=0.9' },
      }),
    );
    expect(rewrittenPath(detected)).toBe('/en/exams');
    expect(detected.headers.get('set-cookie')).toBeNull();
  });

  it('passes files, the API and internal routes through untouched', async () => {
    for (const path of ['/robots.txt', '/v1/public/settings', '/api/internal/health']) {
      const response = await run(path);
      expect(response.headers.get('x-middleware-next')).toBe('1');
      expect(rewrittenPath(response)).toBeNull();
    }
  });

  it('never runs for build assets, uploaded media or the engine’s files', () => {
    const matchers = config.matcher.map((pattern) => new RegExp(`^${pattern}$`, 'u'));
    const proxied = (path: string): boolean => matchers.some((matcher) => matcher.test(path));
    expect(proxied('/image-tools')).toBe(true);
    expect(proxied('/robots.txt')).toBe(true);
    for (const path of [
      '/_next/static/chunks/a.js',
      '/media/0123456789abcdef.png',
      `${ENGINE_ASSET_PATHS.pdfjs.wasmUrl}openjpeg.wasm`,
      ...ENGINE_ASSET_PATHS.fonts.map((font) => font.url),
    ]) {
      expect(proxied(path), path).toBe(false);
    }
  });

  it('answers with a 503 maintenance page and Retry-After while maintenance is on', async () => {
    settings.current = {
      maintenance: { enabled: true, retryAfterSeconds: 600 },
      indexNowKey: null,
      presetPages: new Set(),
    };
    const response = await run('/hi/merge-pdf');
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('600');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toContain('lang="hi"');
  });

  it('serves the IndexNow key file at the root', async () => {
    settings.current = {
      maintenance: { enabled: false, retryAfterSeconds: 1800 },
      indexNowKey: 'a1b2c3d4e5f6a7b8',
      presetPages: new Set(),
    };
    const response = await run('/a1b2c3d4e5f6a7b8.txt');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe('a1b2c3d4e5f6a7b8');
  });

  it('rewrites preset pages that are not published to the 404 page, keeping the RSC query', async () => {
    settings.current = {
      maintenance: { enabled: false, retryAfterSeconds: 1800 },
      indexNowKey: null,
      presetPages: new Set(['/exams/ssc-cgl']),
    };
    expect(rewrittenPath(await run('/exams/ssc-cgl'))).toBe('/en/exams/ssc-cgl');
    expect(rewrittenPath(await run('/hi/exams/other-exam'))).toBe('/hi/page-not-found');
    const prefetch = await run('/exams/other-exam?_rsc=abc12');
    const target = new URL(prefetch.headers.get('x-middleware-rewrite') ?? '');
    expect(target.pathname).toBe('/en/page-not-found');
    expect(target.search).toBe('?_rsc=abc12');
    expect(target.origin).toBe('http://localhost:3000');
  });
});
