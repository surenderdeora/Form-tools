import type { RequestHandler } from 'express';
import { API_ROUTES } from '@formtools/shared/routes';
import { CSP_REPORT_CONTENT_TYPES } from '../../http/body';
import { requestContext } from '../../http/context';
import { defineRoute, type AnyRouteSpec, type HandlerInput } from '../../http/route';
import { cspReportBodySchema, type CspReportBody } from './schema';
import type { CspReportService } from './service';

export function createCspController(service: CspReportService) {
  return {
    record: ({ req, res, body }: HandlerInput<CspReportBody, undefined, undefined>): void => {
      service.record(body, requestContext(req).requestId);
      res.status(204).end();
    },
  };
}

export function cspRoutes(
  service: CspReportService,
  limits: readonly RequestHandler[],
): AnyRouteSpec[] {
  const controller = createCspController(service);
  return [
    defineRoute({
      method: 'post',
      path: API_ROUTES.cspReport,
      summary: 'Content-Security-Policy violation reports (report-uri and Reporting API)',
      tags: ['public'],
      middleware: limits,
      request: { body: cspReportBodySchema, bodyContentTypes: CSP_REPORT_CONTENT_TYPES },
      responses: { 204: { description: 'Report accepted' } },
      handler: controller.record,
    }),
  ];
}
