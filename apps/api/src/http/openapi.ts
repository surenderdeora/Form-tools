/**
 * OpenAPI 3.1 document generated from the route specs and their shared zod schemas
 * (ADR-0019: zod 4 native JSON Schema, draft 2020-12). Served only outside production.
 */
import { z } from 'zod';
import { problemSchema, PROBLEM_CONTENT_TYPE } from '@formtools/shared/problem';
import type { AnyRouteSpec } from './route';

type JsonObject = Record<string, unknown>;

function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): JsonObject {
  // Transforms and custom refinements have no JSON Schema form; they are described as "any".
  return z.toJSONSchema(schema, { target: 'draft-2020-12', io, unrepresentable: 'any' });
}

function openApiPath(path: string): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

function parameters(route: AnyRouteSpec): JsonObject[] {
  const result: JsonObject[] = [];
  for (const [location, schema] of [
    ['path', route.request?.params],
    ['query', route.request?.query],
  ] as const) {
    if (schema === undefined) continue;
    const object = jsonSchema(schema, 'input');
    const properties = (object.properties ?? {}) as Record<string, JsonObject>;
    const required = new Set(Array.isArray(object.required) ? (object.required as string[]) : []);
    for (const [name, property] of Object.entries(properties)) {
      result.push({
        name,
        in: location,
        required: location === 'path' || required.has(name),
        schema: property,
      });
    }
  }
  return result;
}

export interface OpenApiInfo {
  readonly title: string;
  readonly version: string;
}

export function buildOpenApiDocument(
  routes: readonly AnyRouteSpec[],
  info: OpenApiInfo,
): JsonObject {
  const paths: Record<string, Record<string, JsonObject>> = {};
  const problem = { schema: jsonSchema(problemSchema, 'output') };
  for (const route of routes) {
    const path = openApiPath(route.path);
    const responses: Record<string, JsonObject> = {};
    for (const [status, response] of Object.entries(route.responses)) {
      responses[status] = {
        description: response.description,
        ...(response.schema === undefined
          ? {}
          : {
              content: {
                [response.contentType ?? 'application/json']: {
                  schema: jsonSchema(response.schema, 'output'),
                },
              },
            }),
      };
    }
    responses.default = {
      description: 'Problem details (RFC 9457)',
      content: { [PROBLEM_CONTENT_TYPE]: problem },
    };
    const body = route.request?.body;
    const operation: JsonObject = {
      summary: route.summary,
      tags: [...route.tags],
      operationId: `${route.method}${path.replace(/[^A-Za-z0-9]+(.)?/g, (_match, next: string | undefined) => (next ?? '').toUpperCase())}`,
      parameters: parameters(route),
      responses,
      ...(body === undefined
        ? {}
        : {
            requestBody: {
              required: true,
              content: Object.fromEntries(
                (route.request?.bodyContentTypes ?? ['application/json']).map((type) => [
                  type,
                  { schema: jsonSchema(body, 'input') },
                ]),
              ),
            },
          }),
    };
    paths[path] = { ...paths[path], [route.method]: operation };
  }
  return {
    openapi: '3.1.0',
    info: { title: info.title, version: info.version },
    jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema',
    paths,
  };
}
