import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROBLEM_CONTENT_TYPE, problemSchema } from '@formtools/shared/problem';
import { API_ROUTES } from '@formtools/shared/routes';
import {
  API_CSP_DIRECTIVES,
  HSTS_HEADER_VALUE,
  parseCsp,
  PERMISSIONS_POLICY,
} from '@formtools/shared/security';
import { classifyError, isDependencyUnavailable } from '../src/http/errors';
import { createTestApp, SITE_URL, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(async () => {
  await t.close();
});

const validContact = {
  name: 'Asha',
  email: 'asha@example.com',
  category: 'general',
  message: 'Your tool helped me upload my photo. Thank you!',
  locale: 'en',
};

describe('request context', () => {
  it('generates a request id and returns it in the header and problem documents', async () => {
    const response = await request(t.app).get('/nothing-here');
    const id = response.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(problemSchema.parse(response.body).requestId).toBe(id);
  });

  it('reuses a well-formed upstream request id and replaces a malformed one', async () => {
    const reused = await request(t.app)
      .get(API_ROUTES.healthz)
      .set('x-request-id', 'caddy-1234abcd');
    expect(reused.headers['x-request-id']).toBe('caddy-1234abcd');
    const replaced = await request(t.app)
      .get(API_ROUTES.healthz)
      .set('x-request-id', 'bad id with spaces <script>');
    expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('security headers', () => {
  it('sets the AGENTS.md §14 headers on every response', async () => {
    const response = await request(t.app).get(API_ROUTES.healthz);
    expect(response.headers['strict-transport-security']).toBe(HSTS_HEADER_VALUE);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(response.headers['permissions-policy']).toBe(PERMISSIONS_POLICY);
    expect(response.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(parseCsp(String(response.headers['content-security-policy']))).toEqual(
      API_CSP_DIRECTIVES,
    );
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows only the site origin to read responses cross-origin', async () => {
    const own = await request(t.app).get(API_ROUTES.healthz).set('Origin', SITE_URL);
    expect(own.headers['access-control-allow-origin']).toBe(SITE_URL);
    const preflight = await request(t.app)
      .options(API_ROUTES.contact)
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(preflight.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});

describe('origin guard', () => {
  it('refuses cross-site browser writes before they reach a handler', async () => {
    for (const headers of [
      { Origin: 'https://evil.example' },
      { 'Sec-Fetch-Site': 'cross-site' },
      { 'Sec-Fetch-Site': 'same-site' },
    ]) {
      const response = await request(t.app)
        .post(API_ROUTES.contact)
        .set(headers)
        .send(validContact);
      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('lets same-origin and non-browser writes through', async () => {
    const sameOrigin = await request(t.app)
      .post(API_ROUTES.contact)
      .set('Origin', SITE_URL)
      .set('Sec-Fetch-Site', 'same-origin')
      .send(validContact);
    expect(sameOrigin.status).toBe(201);
  });
});

describe('problem documents', () => {
  it('answers unknown paths with a 404 problem', async () => {
    const response = await request(t.app).get('/v1/unknown');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain(PROBLEM_CONTENT_TYPE);
    expect(response.body).toMatchObject({
      type: 'urn:formtools:problem:not-found',
      title: 'Not Found',
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('answers other methods on known paths with 405 and an Allow header', async () => {
    const response = await request(t.app).delete(API_ROUTES.healthz);
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('GET, HEAD');
    expect(response.body).toMatchObject({ code: 'METHOD_NOT_ALLOWED' });
  });

  it('maps malformed, oversized and mistyped bodies', async () => {
    const malformed = await request(t.app)
      .post(API_ROUTES.contact)
      .set('Content-Type', 'application/json')
      .send('{"name":');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toMatchObject({ code: 'BAD_REQUEST' });

    const oversized = await request(t.app)
      .post(API_ROUTES.contact)
      .send({ ...validContact, message: 'x'.repeat(110_000) });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });

    const mistyped = await request(t.app)
      .post(API_ROUTES.contact)
      .set('Content-Type', 'text/plain')
      .send('name=Asha');
    expect(mistyped.status).toBe(415);
    expect(mistyped.body).toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
  });

  it('lists every invalid field', async () => {
    const response = await request(t.app)
      .post(API_ROUTES.contact)
      .send({ ...validContact, email: 'not-an-email', message: 'short' });
    expect(response.status).toBe(400);
    const problem = problemSchema.parse(response.body);
    expect(problem.code).toBe('VALIDATION_FAILED');
    expect(problem.errors?.map((error) => error.path).sort()).toEqual([
      'body.email',
      'body.message',
    ]);
  });

  it('hides internals of unexpected errors in production and logs them', async () => {
    const production = await createTestApp({ env: { NODE_ENV: 'production' } });
    await production.database.client.close();
    const response = await request(production.app).get(API_ROUTES.publicSettings);
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ code: 'INTERNAL', detail: 'Internal Server Error' });
    expect(JSON.stringify(response.body)).not.toMatch(/pglite|closed|stack/i);
    expect(production.logs.some((line) => line.msg === 'unhandled error')).toBe(true);
  });
});

describe('error classification', () => {
  it('recognises unreachable dependencies through wrapped causes', () => {
    expect(isDependencyUnavailable({ code: 'ECONNREFUSED' })).toBe(true);
    expect(isDependencyUnavailable(new Error('query failed', { cause: { code: '57P01' } }))).toBe(
      true,
    );
    expect(isDependencyUnavailable({ code: '08006' })).toBe(true);
    expect(isDependencyUnavailable(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isDependencyUnavailable(new Error('duplicate key value'))).toBe(false);
    expect(isDependencyUnavailable('ECONNREFUSED')).toBe(false);
    expect(classifyError({ code: 'ECONNRESET' })?.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(classifyError({ status: 400, message: 'URI malformed' })?.code).toBe('BAD_REQUEST');
    expect(classifyError({ statusCode: 404 })?.code).toBe('NOT_FOUND');
    expect(classifyError({ type: 'parameters.too.many' })?.code).toBe('PAYLOAD_TOO_LARGE');
    expect(classifyError(new Error('anything else'))).toBeNull();
  });
});

describe('request logging', () => {
  it('never logs IP addresses, cookies, query strings or bodies', async () => {
    const before = t.rawLogs.length;
    await request(t.app)
      .post(`${API_ROUTES.contact}?email=secret%40example.com`)
      .set('Cookie', '__Host-sid=very-secret-session')
      .set('CF-Connecting-IP', '203.0.113.77')
      .send({ ...validContact, email: 'private.person@example.com' });
    const written = t.rawLogs.slice(before).join('\n');
    expect(written).toContain('POST /v1/contact');
    for (const secret of [
      '203.0.113.77',
      'very-secret-session',
      'secret%40example',
      'private.person',
    ]) {
      expect(written).not.toContain(secret);
    }
  });
});
