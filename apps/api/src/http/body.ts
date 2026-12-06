/**
 * Request body limits (AGENTS.md §13): JSON 100 KB by default, analytics batches 8 KB, CSP
 * reports 16 KB. Each path gets exactly one parser, so a smaller limit cannot be bypassed.
 */
import express, { type RequestHandler } from 'express';
import { BODY_LIMITS, KIB } from '@formtools/shared/constants';
import { API_ROUTES } from '@formtools/shared/routes';

/** Media types browsers use for CSP violation reports (legacy report-uri and Reporting API). */
export const CSP_REPORT_CONTENT_TYPES = [
  'application/csp-report',
  'application/reports+json',
  'application/json',
] as const;

/** `navigator.sendBeacon` posts analytics as text/plain or JSON. */
export const EVENTS_CONTENT_TYPES = ['application/json', 'text/plain'] as const;

export const CSP_REPORT_LIMIT_BYTES = 16 * KIB;

export function bodyParsers(): RequestHandler {
  // Typed as Express handlers: the parsers are declared for plain IncomingMessage objects.
  const json: RequestHandler = express.json({ limit: BODY_LIMITS.json });
  const events: RequestHandler = express.json({
    limit: BODY_LIMITS.events,
    type: [...EVENTS_CONTENT_TYPES],
  });
  const cspReports: RequestHandler = express.json({
    limit: CSP_REPORT_LIMIT_BYTES,
    type: [...CSP_REPORT_CONTENT_TYPES],
  });
  return (req, res, next) => {
    switch (req.path) {
      case API_ROUTES.events:
      case API_ROUTES.eventsPing:
        events(req, res, next);
        return;
      case API_ROUTES.cspReport:
        cspReports(req, res, next);
        return;
      default:
        json(req, res, next);
    }
  };
}
