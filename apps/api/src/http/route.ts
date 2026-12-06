/**
 * Typed route definitions. Each module exports RouteSpecs; `mountRoutes` registers them with the
 * per-route middleware order from AGENTS.md §13 (rate limits → auth/CSRF/RBAC → zod validation →
 * handler) and answers 405 with an Allow header for known paths. The same specs generate the
 * OpenAPI document, so documentation cannot drift from the implementation.
 */
import type { IncomingHttpHeaders } from 'node:http';
import type { Request, RequestHandler, Response, Router } from 'express';
import type { z } from 'zod';
import { AppError } from '@formtools/shared/errors';
import type { ProblemFieldError } from '@formtools/shared/problem';
import { sendProblem } from './problem';

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface ResponseSpec {
  readonly description: string;
  readonly schema?: z.ZodType;
  /** Defaults to application/json (problem responses are documented automatically). */
  readonly contentType?: string;
}

export interface RequestSchemas<B, Q, P> {
  readonly body?: z.ZodType<B>;
  /** Accepted request body media types (documentation; parsing is configured in body.ts). */
  readonly bodyContentTypes?: readonly string[];
  readonly query?: z.ZodType<Q>;
  readonly params?: z.ZodType<P>;
}

export interface HandlerInput<B, Q, P> {
  readonly req: Request;
  readonly res: Response;
  readonly body: B;
  readonly query: Q;
  readonly params: P;
}

export interface RouteSpec<B = undefined, Q = undefined, P = undefined> {
  readonly method: HttpMethod;
  /** Express 5 path syntax (`/v1/admin/presets/:id`). */
  readonly path: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly request?: RequestSchemas<B, Q, P>;
  readonly responses: Readonly<Record<number, ResponseSpec>>;
  /** Runs before validation: rate limits first, then authentication/CSRF/RBAC. */
  readonly middleware?: readonly RequestHandler[];
  readonly handler: (input: HandlerInput<B, Q, P>) => Promise<void> | void;
}

/** Type-erased spec for registries (handlers only ever see their own validated input). */
export interface AnyRouteSpec {
  readonly method: HttpMethod;
  readonly path: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly request?: {
    readonly body?: z.ZodType;
    readonly bodyContentTypes?: readonly string[];
    readonly query?: z.ZodType;
    readonly params?: z.ZodType;
  };
  readonly responses: Readonly<Record<number, ResponseSpec>>;
  readonly middleware?: readonly RequestHandler[];
  readonly run: RequestHandler;
}

/** Validation failure with per-field messages for the problem document. */
export class RequestValidationError extends AppError {
  readonly fieldErrors: readonly ProblemFieldError[];

  constructor(fieldErrors: readonly ProblemFieldError[]) {
    super('VALIDATION_FAILED', { fields: fieldErrors.length });
    this.fieldErrors = fieldErrors;
  }
}

export function hasRequestBody(headers: IncomingHttpHeaders): boolean {
  const length = headers['content-length'];
  return headers['transfer-encoding'] !== undefined || (length !== undefined && length !== '0');
}

function issuesOf(location: string, error: z.ZodError): ProblemFieldError[] {
  return error.issues.map((issue) => ({
    path: [location, ...issue.path.map(String)].join('.'),
    message: issue.message,
  }));
}

function parsePart<T>(
  schema: z.ZodType<T> | undefined,
  value: unknown,
  location: string,
  errors: ProblemFieldError[],
): T | undefined {
  if (schema === undefined) return undefined;
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  errors.push(...issuesOf(location, result.error));
  return undefined;
}

/**
 * Declares a route. Type parameters are inferred from the request schemas; parts without a
 * schema are `undefined` in the handler.
 */
export function defineRoute<B = undefined, Q = undefined, P = undefined>(
  spec: RouteSpec<B, Q, P>,
): AnyRouteSpec {
  const run: RequestHandler = async (req, res) => {
    const schemas = spec.request;
    if (schemas?.body !== undefined && req.body === undefined && hasRequestBody(req.headers)) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    }
    const errors: ProblemFieldError[] = [];
    const body = parsePart(schemas?.body, req.body, 'body', errors);
    const query = parsePart(schemas?.query, req.query, 'query', errors);
    const params = parsePart(schemas?.params, req.params, 'params', errors);
    if (errors.length > 0) throw new RequestValidationError(errors);
    // Each part is either validated by its schema or absent (undefined) by definition.
    await spec.handler({ req, res, body: body as B, query: query as Q, params: params as P });
  };
  const { handler: _handler, ...rest } = spec;
  return { ...rest, run };
}

/** Registers routes on a router and answers 405 for other methods on the same paths. */
export function mountRoutes(router: Router, routes: readonly AnyRouteSpec[]): void {
  const methodsByPath = new Map<string, Set<string>>();
  for (const route of routes) {
    router[route.method](route.path, ...(route.middleware ?? []), route.run);
    const methods = methodsByPath.get(route.path) ?? new Set<string>();
    methods.add(route.method.toUpperCase());
    if (route.method === 'get') methods.add('HEAD');
    methodsByPath.set(route.path, methods);
  }
  for (const [path, methods] of methodsByPath) {
    const allow = [...methods].sort().join(', ');
    router.all(path, (req, res) => {
      res.setHeader('Allow', allow);
      sendProblem(req, res, new AppError('METHOD_NOT_ALLOWED'));
    });
  }
}
