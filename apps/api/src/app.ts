/**
 * The Express application. Global middleware order follows AGENTS.md §13:
 *   requestId → pino-http → helmet → CORS (same origin) → body limits → [per route: rate limits →
 *   auth/CSRF/RBAC → zod validation → handler] → 404 → problem+json error handler.
 */
import express, { type Express } from 'express';
import { API_ROUTES } from '@formtools/shared/routes';
import type { AppDeps } from './deps';
import { bodyParsers } from './http/body';
import { createTrustMatcher } from './http/client-ip';
import { requestContextMiddleware } from './http/context';
import { errorHandler, notFoundHandler } from './http/errors';
import { httpLogger } from './http/logging';
import { buildOpenApiDocument } from './http/openapi';
import { rateLimits, RATE_LIMIT_RULES, type RateLimitDeps } from './http/rate-limit';
import { defineRoute, mountRoutes, type AnyRouteSpec, type HandlerInput } from './http/route';
import { corsPolicy, originGuard, securityHeaders } from './http/security';
import { createContactRepository } from './modules/contact/repository';
import { contactRoutes } from './modules/contact/routes';
import { createContactService } from './modules/contact/service';
import { cspRoutes } from './modules/csp/routes';
import { createCspReportService } from './modules/csp/service';
import { healthRoutes } from './modules/health/routes';
import { createIntegrationSecretsRepository } from './modules/integrations/repository';
import { createIntegrationSecretsService } from './modules/integrations/service';
import { createPresetsRepository } from './modules/presets/repository';
import { presetsRoutes } from './modules/presets/routes';
import { createPresetsService } from './modules/presets/service';
import { NO_STORE } from './modules/public-cache';
import { createSettingsRepository } from './modules/settings/repository';
import { settingsRoutes } from './modules/settings/routes';
import { createSettingsService } from './modules/settings/service';

export interface ApiApplication {
  readonly app: Express;
  /** Every registered route (used for the OpenAPI document and tests). */
  readonly routes: readonly AnyRouteSpec[];
}

export function createApp(deps: AppDeps): ApiApplication {
  const { env, logger } = deps;
  const isProduction = env.NODE_ENV === 'production';
  const limits: RateLimitDeps = {
    storeFor: deps.rateLimitStore,
    keyer: deps.clientKeyer,
    logger,
  };

  const secrets = createIntegrationSecretsService({
    repository: createIntegrationSecretsRepository(deps.db),
    secretBox: deps.secretBox,
    logger,
  });
  const presetsRepository = createPresetsRepository(deps.db);
  const presets = createPresetsService({
    repository: presetsRepository,
    cache: deps.cache,
    logger,
  });
  const settings = createSettingsService({
    repository: createSettingsRepository(deps.db),
    presets: presetsRepository,
    secrets,
    cache: deps.cache,
    logger,
  });
  const contact = createContactService({
    repository: createContactRepository(deps.db),
    settings,
    secrets,
    turnstile: deps.turnstile,
    logger,
    expectedHostname: isProduction ? new URL(env.SITE_URL).hostname : null,
  });

  const publicReads = rateLimits(RATE_LIMIT_RULES.publicRead, limits);
  const routes: AnyRouteSpec[] = [
    ...healthRoutes(deps.probes, env.APP_VERSION),
    ...settingsRoutes(settings, publicReads),
    ...presetsRoutes(presets, publicReads),
    ...contactRoutes(contact, rateLimits(RATE_LIMIT_RULES.contact, limits)),
    ...cspRoutes(createCspReportService(logger), rateLimits(RATE_LIMIT_RULES.cspReport, limits)),
  ];
  if (!isProduction) {
    // API documentation is a development aid only (AGENTS.md §13).
    const document = buildOpenApiDocument(routes, { title: 'API', version: env.APP_VERSION });
    routes.push(
      defineRoute({
        method: 'get',
        path: API_ROUTES.openapi,
        summary: 'OpenAPI 3.1 description of this API (not served in production)',
        tags: ['system'],
        responses: { 200: { description: 'OpenAPI document' } },
        handler: ({ res }: HandlerInput<undefined, undefined, undefined>) => {
          res.setHeader('Cache-Control', NO_STORE);
          res.json(document);
        },
      }),
    );
  }

  const app = express();
  app.disable('x-powered-by');
  // Lets Express read X-Forwarded-Proto from our own proxies; client identity never comes from
  // X-Forwarded-For (see http/client-ip.ts).
  app.set('trust proxy', [...env.TRUST_PROXY]);
  app.set('query parser', 'simple');

  app.use(requestContextMiddleware(createTrustMatcher(env.TRUST_PROXY)));
  app.use(httpLogger(logger));
  app.use(securityHeaders());
  app.use(corsPolicy(env.SITE_URL));
  app.use(originGuard(env.SITE_URL));
  app.use(bodyParsers());

  const router = express.Router();
  mountRoutes(router, routes);
  app.use(router);

  app.use(notFoundHandler());
  app.use(errorHandler(logger, !isProduction));
  return { app, routes };
}
