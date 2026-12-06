import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API_ROUTES } from '@formtools/shared/routes';
import { normalizeCspReport, sanitizeReportUrl } from '../src/modules/csp/service';
import { createTestApp, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(async () => {
  await t.close();
});

const legacy = {
  'csp-report': {
    'document-uri': 'https://forms.example/resize-image-to-20kb?w=200&email=a%40b.c#top',
    'blocked-uri': 'https://ads.example/script.js?id=42',
    'violated-directive': 'script-src-elem',
    'effective-directive': 'script-src-elem',
    disposition: 'report',
    'original-policy': "script-src 'self'",
    'line-number': 12,
  },
};

describe('POST /v1/csp-report', () => {
  it('accepts legacy reports and logs them without query strings', async () => {
    const before = t.rawLogs.length;
    const response = await request(t.app)
      .post(API_ROUTES.cspReport)
      .set('Content-Type', 'application/csp-report')
      .send(JSON.stringify(legacy));
    expect(response.status).toBe(204);
    const written = t.rawLogs.slice(before).join('\n');
    expect(written).toContain('https://forms.example/resize-image-to-20kb');
    expect(written).toContain('https://ads.example/script.js');
    expect(written).not.toContain('email=');
    expect(written).not.toContain('id=42');
  });

  it('accepts Reporting API batches and skips other report types', async () => {
    const response = await request(t.app)
      .post(API_ROUTES.cspReport)
      .set('Content-Type', 'application/reports+json')
      .send(
        JSON.stringify([
          {
            type: 'csp-violation',
            url: 'https://forms.example/',
            body: {
              blockedURL: 'inline',
              effectiveDirective: 'script-src-elem',
              disposition: 'enforce',
            },
          },
          { type: 'deprecation', body: {} },
        ]),
      );
    expect(response.status).toBe(204);
  });

  it('rejects malformed and oversized reports', async () => {
    const malformed = await request(t.app)
      .post(API_ROUTES.cspReport)
      .set('Content-Type', 'application/csp-report')
      .send(JSON.stringify({ unexpected: true }));
    expect(malformed.status).toBe(400);
    const oversized = await request(t.app)
      .post(API_ROUTES.cspReport)
      .set('Content-Type', 'application/csp-report')
      .send(JSON.stringify({ 'csp-report': { 'document-uri': 'x'.repeat(20_000) } }));
    expect(oversized.status).toBe(413);
  });
});

describe('CSP report normalization', () => {
  it('keeps keywords, reduces URLs to origin + path and caps length', () => {
    expect(sanitizeReportUrl('inline')).toBe('inline');
    expect(sanitizeReportUrl('eval')).toBe('eval');
    expect(sanitizeReportUrl(undefined)).toBe('(none)');
    expect(sanitizeReportUrl('data:image/png;base64,AAAA')).toBe('data');
    expect(sanitizeReportUrl('::not a url::')).toBe('(invalid)');
    expect(sanitizeReportUrl(`https://forms.example/${'a'.repeat(300)}`)).toHaveLength(200);
  });

  it('normalizes both formats and caps the batch size', () => {
    const [fromLegacy] = normalizeCspReport({
      'csp-report': { 'violated-directive': 'img-src', 'source-file': 'https://x.example/a.js?q' },
    });
    expect(fromLegacy).toEqual({
      directive: 'img-src',
      blocked: '(none)',
      document: '(none)',
      source: 'https://x.example/a.js',
      line: null,
      column: null,
      disposition: 'enforce',
    });
    const batch = Array.from({ length: 30 }, () => ({
      type: 'csp-violation',
      body: { effectiveDirective: 'img-src', sourceFile: 'https://x.example/b.js' },
    }));
    const normalized = normalizeCspReport(batch);
    expect(normalized).toHaveLength(20);
    expect(normalized[0]?.document).toBe('(none)');
    expect(normalized[0]?.source).toBe('https://x.example/b.js');
  });
});
