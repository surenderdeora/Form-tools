import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  API_CSP_DIRECTIVES,
  BASELINE_SECURITY_HEADERS,
  HSTS_HEADER_VALUE,
  parseCsp,
  PERMISSIONS_POLICY,
  serializeCsp,
} from './security';

describe('baseline security headers', () => {
  it('match AGENTS.md §14', () => {
    expect(HSTS_HEADER_VALUE).toBe('max-age=63072000; includeSubDomains');
    expect(PERMISSIONS_POLICY).toBe(
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    );
    expect(BASELINE_SECURITY_HEADERS).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    });
  });
});

describe('Content-Security-Policy helpers', () => {
  it('serialize the API policy in the usual header form', () => {
    expect(serializeCsp(API_CSP_DIRECTIVES)).toBe(
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
  });

  it('parse compact and untidy headers', () => {
    expect(
      parseCsp("Default-Src 'self';;  img-src  'self' data: ;upgrade-insecure-requests"),
    ).toEqual({
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:'],
      'upgrade-insecure-requests': [],
    });
    expect(parseCsp('')).toEqual({});
  });

  it('round-trip any policy', () => {
    const name = fc.stringMatching(/^[a-z]+(?:-[a-z]+)*$/);
    const source = fc.stringMatching(/^[!-:<-~]+$/);
    fc.assert(
      fc.property(fc.dictionary(name, fc.array(source, { maxLength: 4 })), (directives) => {
        expect(parseCsp(serializeCsp(directives))).toEqual(directives);
      }),
    );
  });
});
