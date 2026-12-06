import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { API_ROUTES } from '@formtools/shared/routes';
import { buildOpenApiDocument } from '../src/http/openapi';
import { defineRoute } from '../src/http/route';
import { createTestApp, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(async () => {
  await t.close();
});

interface OpenApiDocument {
  openapi: string;
  paths: Record<string, Record<string, Record<string, unknown>>>;
}

describe('OpenAPI document', () => {
  it('describes every route with its schemas outside production', async () => {
    const response = await request(t.app).get(API_ROUTES.openapi);
    expect(response.status).toBe(200);
    const document = response.body as OpenApiDocument;
    expect(document.openapi).toBe('3.1.0');
    expect(Object.keys(document.paths).sort()).toEqual(
      [
        API_ROUTES.contact,
        API_ROUTES.cspReport,
        API_ROUTES.healthz,
        API_ROUTES.publicPresets,
        API_ROUTES.publicSettings,
        API_ROUTES.readyz,
      ].sort(),
    );
    const contact = document.paths[API_ROUTES.contact]?.post;
    expect(contact?.operationId).toBe('postV1Contact');
    expect(JSON.stringify(contact?.requestBody)).toContain('"privacyRequestType"');
    const csp = document.paths[API_ROUTES.cspReport]?.post;
    expect(Object.keys((csp?.requestBody as { content: object }).content)).toEqual([
      'application/csp-report',
      'application/reports+json',
      'application/json',
    ]);
    expect(JSON.stringify(document.paths[API_ROUTES.readyz]?.get?.responses)).toContain('"503"');
  });

  it('documents path and query parameters', () => {
    const document = buildOpenApiDocument(
      [
        defineRoute({
          method: 'get',
          path: '/v1/items/:id',
          summary: 'One item',
          tags: ['test'],
          request: {
            params: z.object({ id: z.uuid() }),
            query: z.object({ fields: z.string().optional(), page: z.string() }),
          },
          responses: { 200: { description: 'Item' } },
          handler: () => undefined,
        }),
      ],
      { title: 'Test', version: '1' },
    ) as unknown as OpenApiDocument;
    const operation = document.paths['/v1/items/{id}']?.get;
    const parameters = (operation?.parameters ?? []) as {
      name: string;
      in: string;
      required: boolean;
      schema: Record<string, unknown>;
    }[];
    expect(
      parameters.map((parameter) => [parameter.name, parameter.in, parameter.required]),
    ).toEqual([
      ['id', 'path', true],
      ['fields', 'query', false],
      ['page', 'query', true],
    ]);
    expect(parameters[0]?.schema).toMatchObject({ type: 'string', format: 'uuid' });
    expect(parameters[1]?.schema).toEqual({ type: 'string' });
    expect(parameters[2]?.schema).toEqual({ type: 'string' });
  });

  it('is not served in production', async () => {
    const production = await createTestApp({
      database: t.database,
      env: { NODE_ENV: 'production' },
    });
    const response = await request(production.app).get(API_ROUTES.openapi);
    expect(response.status).toBe(404);
  });
});
