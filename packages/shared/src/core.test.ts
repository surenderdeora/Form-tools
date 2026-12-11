import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from './cache-keys';
import {
  AppError,
  deserializeAppError,
  ERROR_CODE_LIST,
  ERROR_CODES,
  isAppError,
  isErrorCode,
  toAppError,
} from './errors';
import { FEATURE_FLAG_NAMES, FEATURE_FLAGS, resolveFeatureFlags } from './feature-flags';
import { isLocale, LOCALES, mapLocales, mapLocalesAsync, matchLocale } from './i18n/index';
import {
  PROBLEM_CONTENT_TYPE,
  problemToAppError,
  problemType,
  statusTitle,
  toProblem,
} from './problem';
import { err, isErr, isOk, mapResult, ok, unwrap } from './result';
import {
  absoluteUrl,
  API_ROUTES,
  COMPANY_PAGES,
  isApiPath,
  isSlug,
  LEGAL_PAGES,
  localizePath,
  POLICY_PAGES,
  presetHub,
  presetPageTarget,
  presetPath,
  RESERVED_SEGMENTS,
  ROUTES,
  splitLocale,
} from './routes';
import {
  byteRangeForKb,
  bytesToKb,
  fromPixels,
  isValidByteRange,
  isWithinRange,
  maxBytesForKb,
  minBytesForKb,
  sizeBucket,
  toPixels,
} from './units';

describe('result', () => {
  it('wraps values and errors', () => {
    const good = ok(2);
    const bad = err(new AppError('INTERNAL'));
    expect(isOk(good)).toBe(true);
    expect(isErr(bad)).toBe(true);
    expect(mapResult(good, (value) => value * 3)).toEqual(ok(6));
    expect(mapResult(bad, (value: number) => value * 3)).toBe(bad);
    expect(unwrap(good)).toBe(2);
    expect(() => unwrap(bad)).toThrow(AppError);
    expect(() => unwrap(err('plain'))).toThrow('plain');
  });
});

describe('errors', () => {
  it('every code has a consistent spec', () => {
    for (const code of ERROR_CODE_LIST) {
      const spec = ERROR_CODES[code];
      expect(spec.i18nKey).toBe(`errors.${code}`);
      expect(spec.httpStatus).toBeGreaterThanOrEqual(400);
      expect(spec.httpStatus).toBeLessThan(600);
    }
  });

  it('exposes spec fields and serializes without the cause', () => {
    const cause = new Error('db down');
    const error = new AppError('DEPENDENCY_UNAVAILABLE', { service: 'db' }, { cause });
    expect(error.httpStatus).toBe(503);
    expect(error.retryable).toBe(true);
    expect(error.logLevel).toBe('error');
    expect(error.i18nKey).toBe('errors.DEPENDENCY_UNAVAILABLE');
    expect(error.cause).toBe(cause);
    expect(error.toJSON()).toEqual({ code: 'DEPENDENCY_UNAVAILABLE', details: { service: 'db' } });
    expect(new AppError('NOT_FOUND').toJSON()).toEqual({ code: 'NOT_FOUND' });
    expect(isAppError(error)).toBe(true);
    expect(isAppError(cause)).toBe(false);
  });

  it('round-trips through serialization and rejects junk', () => {
    const original = new AppError('FILE_TOO_LARGE', { sizeMb: 40, maxMb: 30 });
    const copy = deserializeAppError(JSON.parse(JSON.stringify(original)));
    expect(copy.code).toBe('FILE_TOO_LARGE');
    expect(copy.details).toEqual({ sizeMb: 40, maxMb: 30 });
    expect(deserializeAppError({ code: 'NOPE' }).code).toBe('INTERNAL');
    expect(deserializeAppError(null).code).toBe('INTERNAL');
    expect(
      deserializeAppError({ code: 'PDF_CORRUPT', details: { nested: {} } }).details,
    ).toBeUndefined();
    expect(deserializeAppError({ code: 'PDF_CORRUPT', details: [1] }).details).toBeUndefined();
    expect(isErrorCode('PDF_CORRUPT')).toBe(true);
    expect(isErrorCode('toString')).toBe(false);
  });

  it('wraps unknown errors', () => {
    const existing = new AppError('RATE_LIMITED');
    expect(toAppError(existing)).toBe(existing);
    const wrapped = toAppError(new TypeError('boom'), 'PROCESSING_FAILED');
    expect(wrapped.code).toBe('PROCESSING_FAILED');
    expect(wrapped.cause).toBeInstanceOf(TypeError);
    expect(toAppError('x').code).toBe('INTERNAL');
  });
});

describe('problem details', () => {
  it('builds RFC 9457 documents', () => {
    const problem = toProblem(new AppError('VALIDATION_FAILED'), 'req-1', {
      detail: 'Invalid body',
      errors: [{ path: 'email', message: 'Invalid email' }],
      retryAfterSeconds: 5,
    });
    expect(problem).toEqual({
      type: 'urn:formtools:problem:validation-failed',
      title: 'Bad Request',
      status: 400,
      code: 'VALIDATION_FAILED',
      detail: 'Invalid body',
      requestId: 'req-1',
      errors: [{ path: 'email', message: 'Invalid email' }],
      retryAfterSeconds: 5,
    });
    const minimal = toProblem(new AppError('INTERNAL'), 'req-2', { errors: [] });
    expect(minimal.errors).toBeUndefined();
    expect(minimal.detail).toBe('Internal Server Error');
    expect(PROBLEM_CONTENT_TYPE).toBe('application/problem+json');
    expect(problemType('RATE_LIMITED')).toBe('urn:formtools:problem:rate-limited');
    expect(statusTitle(418)).toBe('Error');
  });

  it('parses problems back into AppErrors with sensible fallbacks', () => {
    const problem = toProblem(new AppError('RATE_LIMITED'), 'r', { retryAfterSeconds: 3 });
    const parsed = problemToAppError(problem, 429);
    expect(parsed.code).toBe('RATE_LIMITED');
    expect(parsed.details).toEqual({ retryAfterSeconds: 3 });
    expect(
      problemToAppError(toProblem(new AppError('NOT_FOUND'), 'r'), 404).details,
    ).toBeUndefined();
    expect(problemToAppError({ code: 'CONFLICT' }, 409).code).toBe('CONFLICT');
    expect(problemToAppError('nope', 429).code).toBe('RATE_LIMITED');
    expect(problemToAppError(null, 503).code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(problemToAppError(null, 500).code).toBe('UPSTREAM_FAILED');
    expect(problemToAppError(null, 400).code).toBe('BAD_REQUEST');
  });
});

describe('units (KB rule: max × 1000, min × 1024)', () => {
  it('computes byte bounds that satisfy both KB readings', () => {
    expect(maxBytesForKb(50)).toBe(50_000);
    expect(minBytesForKb(20)).toBe(20_480);
    expect(byteRangeForKb(20, 50)).toEqual({ minBytes: 20_480, maxBytes: 50_000 });
    expect(byteRangeForKb(undefined, 50)).toEqual({ minBytes: 0, maxBytes: 50_000 });
    expect(byteRangeForKb(0, 50)).toEqual({ minBytes: 0, maxBytes: 50_000 });
    expect(byteRangeForKb(49, 50)).toBeNull();
    expect(byteRangeForKb(1, 0)).toBeNull();
    expect(byteRangeForKb(1, Number.NaN)).toBeNull();
  });

  it('counts decimal limits exactly, whichever bytes per KB', () => {
    // In binary, 2.01 × 1000 is 2009.9999999999998 and 4.03 × 1000 is 4030.0000000000005.
    expect(maxBytesForKb(2.01)).toBe(2010);
    expect(maxBytesForKb(0.57)).toBe(570);
    expect(minBytesForKb(4.03, 1000)).toBe(4030);
    expect(maxBytesForKb(1.42, 1024)).toBe(1454);
    expect(minBytesForKb(1.42)).toBe(1455);
    expect(minBytesForKb(19.5)).toBe(19_968);
  });

  it('property: limits with up to 6 decimals give the bytes of exact arithmetic', () => {
    const decimals = fc.integer({ min: 0, max: 6 });
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        decimals,
        fc.constantFrom(1000, 1024),
        (digits, places, bytesPerKb) => {
          const kb = digits / 10 ** places;
          // The exact product of the decimal as written, in integers.
          const [whole = '', fraction = ''] = String(kb).split('.');
          const scale = 10n ** BigInt(fraction.length);
          const product = BigInt(`${whole}${fraction}`) * BigInt(bytesPerKb);
          const down = product / scale;
          const up = product % scale === 0n ? down : down + 1n;
          expect(maxBytesForKb(kb, bytesPerKb)).toBe(Number(down));
          expect(minBytesForKb(kb, bytesPerKb)).toBe(Number(up));
        },
      ),
    );
  });

  it('accepts only ranges with room for at least one byte', () => {
    expect(isValidByteRange({ minBytes: 0, maxBytes: 50_000 })).toBe(true);
    expect(isValidByteRange({ minBytes: 20_480, maxBytes: 20_480 })).toBe(true);
    expect(isValidByteRange({ minBytes: 0, maxBytes: Number.POSITIVE_INFINITY })).toBe(true);
    expect(isValidByteRange({ minBytes: -1, maxBytes: 50_000 })).toBe(false);
    expect(isValidByteRange({ minBytes: 0, maxBytes: 0 })).toBe(false);
    expect(isValidByteRange({ minBytes: 60_000, maxBytes: 50_000 })).toBe(false);
    expect(isValidByteRange({ minBytes: Number.NaN, maxBytes: 50_000 })).toBe(false);
    expect(isValidByteRange({ minBytes: 0, maxBytes: Number.NaN })).toBe(false);
  });

  it('property: any size inside the range is valid under both 1000 and 1024 readings', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        fc.integer({ min: 0, max: 5000 }),
        (maxKb, minKb) => {
          const range = byteRangeForKb(minKb, maxKb);
          if (range === null) return minKb * 1024 > maxKb * 1000;
          const sizes = [range.minBytes, range.maxBytes];
          return sizes.every(
            (bytes) =>
              bytes <= maxKb * 1000 &&
              bytes <= maxKb * 1024 &&
              bytes >= minKb * 1000 &&
              bytes >= minKb * 1024 &&
              isWithinRange(bytes, range),
          );
        },
      ),
    );
  });

  it('formats and buckets sizes', () => {
    expect(bytesToKb(20_480)).toBe(20);
    expect(bytesToKb(51_200)).toBe(50);
    expect(sizeBucket(5 * 1024)).toBe('<10KB');
    expect(sizeBucket(45 * 1024)).toBe('<50KB');
    expect(sizeBucket(31 * 1024 * 1024)).toBe('>=30MB');
  });

  it('converts physical lengths', () => {
    expect(toPixels(200, 'px', 300)).toBe(200);
    expect(toPixels(2, 'in', 300)).toBe(600);
    expect(toPixels(3.5, 'cm', 300)).toBe(413);
    expect(toPixels(45, 'mm', 300)).toBe(531);
    expect(fromPixels(600, 'in', 300)).toBe(2);
    expect(fromPixels(413, 'cm', 300)).toBe(3.5);
    expect(fromPixels(531, 'mm', 300)).toBe(44.96);
    expect(fromPixels(120, 'px', 300)).toBe(120);
  });
});

describe('locales', () => {
  it('recognizes supported locales only', () => {
    expect(LOCALES).toEqual(['en', 'hi']);
    expect(isLocale('hi')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale(3)).toBe(false);
  });

  it('matches Accept-Language by weight', () => {
    expect(matchLocale('hi-IN,hi;q=0.9,en;q=0.8')).toBe('hi');
    expect(matchLocale('fr-FR, en;q=0.5, hi;q=0.7')).toBe('hi');
    expect(matchLocale('fr, de')).toBeNull();
    expect(matchLocale('en;q=0, hi;q=x')).toBeNull();
    expect(matchLocale('')).toBeNull();
    expect(matchLocale(null)).toBeNull();
  });

  it('builds a value for every locale', async () => {
    expect(mapLocales((locale) => locale.toUpperCase())).toEqual({ en: 'EN', hi: 'HI' });
    await expect(mapLocalesAsync((locale) => Promise.resolve(locale.length))).resolves.toEqual({
      en: 2,
      hi: 2,
    });
  });
});

describe('routes', () => {
  it('finds the preset page any path reaches inside the app, published or not', () => {
    expect(presetPageTarget('/exams/ssc-cgl')).toEqual({
      locale: 'en',
      path: '/exams/ssc-cgl',
      slug: 'ssc-cgl',
    });
    expect(presetPageTarget('/hi/passport-visa-photo/Not-A-Slug')).toEqual({
      locale: 'hi',
      path: '/passport-visa-photo/Not-A-Slug',
      slug: 'Not-A-Slug',
    });
    // A first segment that names no locale still reaches the page route when it looks like a
    // file, so the proxy must see it.
    expect(presetPageTarget('/zz/exams/a.png')).toEqual({
      locale: null,
      path: '/exams/a.png',
      slug: 'a.png',
    });
    for (const path of ['/exams', '/exams/', '/hi/exams/', '/exams/a/b', '/examsx/a', '/a/b/c']) {
      expect(presetPageTarget(path), path).toBeNull();
    }
    expect(presetPageTarget('/resize-image-to-kb')).toBeNull();
  });

  it('accepts only lowercase, hyphenated slugs of 2 to 80 characters', () => {
    expect(isSlug('ssc-cgl-2026')).toBe(true);
    for (const value of [
      'a',
      'Ssc',
      'ssc--cgl',
      '-ssc',
      'ssc-',
      'a.png',
      'ssc cgl',
      'x'.repeat(81),
    ]) {
      expect(isSlug(value), value).toBe(false);
    }
  });

  it('builds locale-aware paths', () => {
    expect(localizePath('en', ROUTES.home())).toBe('/');
    expect(localizePath('hi', ROUTES.home())).toBe('/hi');
    expect(localizePath('hi', ROUTES.tool('compress-pdf'))).toBe('/hi/compress-pdf');
    expect(localizePath('en', ROUTES.exam('ssc-cgl'))).toBe('/exams/ssc-cgl');
    expect(presetPath('exam', 'ssc-cgl')).toBe('/exams/ssc-cgl');
    expect(presetPath('passport', 'india')).toBe('/passport-visa-photo/india');
    expect(presetPath('visa', 'schengen')).toBe('/passport-visa-photo/schengen');
    expect(presetHub('visa')).toBe('passport-visa-photo');
    expect(ROUTES.hub('pdf-tools')).toBe('/pdf-tools');
    expect(ROUTES.guide('kb-vs-pixels')).toBe('/guides/kb-vs-pixels');
    expect(ROUTES.guides()).toBe('/guides');
    expect(ROUTES.legal('privacy')).toBe('/privacy');
    expect(ROUTES.search()).toBe('/search');
    expect(ROUTES.offline()).toBe('/offline');
    expect(ROUTES.notFound()).toBe('/page-not-found');
    expect(absoluteUrl('https://example.com', '/')).toBe('https://example.com/');
    expect(absoluteUrl('https://example.com', '/hi/compress-pdf')).toBe(
      'https://example.com/hi/compress-pdf',
    );
  });

  it('groups every trust page exactly once', () => {
    expect([...COMPANY_PAGES, ...POLICY_PAGES].sort()).toEqual([...LEGAL_PAGES].sort());
  });

  it('splits locale prefixes', () => {
    expect(splitLocale('/hi/compress-pdf', LOCALES)).toEqual({
      locale: 'hi',
      path: '/compress-pdf',
    });
    expect(splitLocale('/hi', LOCALES)).toEqual({ locale: 'hi', path: '/' });
    expect(splitLocale('/compress-pdf', LOCALES)).toEqual({ locale: 'en', path: '/compress-pdf' });
    expect(splitLocale('/en/x', LOCALES)).toEqual({ locale: 'en', path: '/en/x' });
    expect(splitLocale('x', LOCALES)).toEqual({ locale: 'en', path: '/x' });
  });

  it('reserves API and system segments', () => {
    expect(RESERVED_SEGMENTS).toContain('v1');
    expect(RESERVED_SEGMENTS).toContain('e');
    expect(RESERVED_SEGMENTS).toContain('sitemap.xml');
    expect(RESERVED_SEGMENTS).toContain(ROUTES.notFound().slice(1));
    expect(isApiPath('/e')).toBe(true);
    expect(isApiPath('/e/ping')).toBe(true);
    expect(isApiPath('/v1/public/settings')).toBe(true);
    expect(isApiPath('/exams')).toBe(false);
    expect(isApiPath('/v10')).toBe(false);
    expect(API_ROUTES.events).toBe('/e');
  });
});

describe('cache keys and feature flags', () => {
  it('namespaces keys and gives every cached item a TTL', () => {
    expect(CACHE_KEYS.session('abc')).toBe('ft:session:abc');
    expect(CACHE_KEYS.rateLimitPrefix('contact')).toBe('ft:rl:contact:');
    expect(CACHE_KEYS.dailySalt('2026-12-06')).toBe('ft:salt:2026-12-06');
    expect(CACHE_KEYS.liveVisitor('h')).toBe('ft:live:visitor:h');
    expect(CACHE_KEYS.mfaPending('t')).toBe('ft:mfa-pending:t');
    expect(CACHE_KEYS.loginFailures('s')).toBe('ft:auth:failures:s');
    expect(CACHE_KEYS.lock('rollup')).toBe('ft:lock:rollup');
    expect(Object.values(CACHE_TTL_SECONDS).every((ttl) => ttl > 0)).toBe(true);
  });

  it('resolves flags from defaults and overrides', () => {
    const defaults = resolveFeatureFlags({});
    for (const name of FEATURE_FLAG_NAMES) expect(defaults[name]).toBe(FEATURE_FLAGS[name].default);
    expect(resolveFeatureFlags({ pwa: false }).pwa).toBe(false);
  });
});
