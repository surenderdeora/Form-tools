/**
 * Security headers (helmet), CORS restricted to the site's own origin, and an origin guard that
 * rejects cross-site browser writes (AGENTS.md §13, §14).
 */
import cors from 'cors';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { AppError } from '@formtools/shared/errors';
import {
  API_CSP_DIRECTIVES,
  CROSS_ORIGIN_OPENER_POLICY,
  HSTS_MAX_AGE_SECONDS,
  PERMISSIONS_POLICY,
  REFERRER_POLICY,
} from '@formtools/shared/security';
import { sendProblem } from './problem';

export function securityHeaders(): RequestHandler[] {
  const permissionsPolicy: RequestHandler = (_req, res, next) => {
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
    next();
  };
  return [
    helmet({
      contentSecurityPolicy: { useDefaults: false, directives: API_CSP_DIRECTIVES },
      strictTransportSecurity: { maxAge: HSTS_MAX_AGE_SECONDS, includeSubDomains: true },
      referrerPolicy: {
        policy: REFERRER_POLICY,
      },
      crossOriginOpenerPolicy: { policy: CROSS_ORIGIN_OPENER_POLICY },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      xFrameOptions: { action: 'deny' },
    }),
    permissionsPolicy,
  ];
}

/** Only the site's own origin may read API responses from a browser. */
export function corsPolicy(siteUrl: string): RequestHandler {
  return cors({
    origin: siteUrl,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    maxAge: 600,
  });
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Browsers always send `Origin` (and `Sec-Fetch-Site`) on cross-site POSTs; such writes are
 * refused. Requests without these headers (non-browser clients) pass on to rate limits and
 * validation. The admin adds its own CSRF token check on top (P8).
 */
export function originGuard(siteUrl: string): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.headers.origin;
    const fetchSite = req.headers['sec-fetch-site'];
    const crossOrigin = origin !== undefined && origin !== siteUrl;
    const crossSite = fetchSite === 'cross-site' || fetchSite === 'same-site';
    if (crossOrigin || crossSite) {
      sendProblem(req, res, new AppError('FORBIDDEN', { reason: 'cross-origin' }));
      return;
    }
    next();
  };
}
