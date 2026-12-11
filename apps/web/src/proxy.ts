/**
 * Request entry point (Next.js 16 proxy, Node.js runtime; ADR-0007, ADR-0035): maintenance mode,
 * the IndexNow key file, 404s for preset pages that are not published (ADR-0071) and locale
 * routing for pages. Static assets never reach it (matcher).
 * The secret admin prefix and its nonce-based CSP are added here in P8.
 */
import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { maintenanceCopy, maintenanceHtml } from './lib/maintenance-page';
import { notFoundPagePath } from './lib/not-found-rewrites';
import { decideProxy } from './lib/proxy-rules';
import { proxySettings } from './lib/proxy-settings';

const localize = createMiddleware(routing);

export async function proxy(request: NextRequest): Promise<Response> {
  const decision = decideProxy(request.nextUrl.pathname, await proxySettings.get());
  switch (decision.kind) {
    case 'maintenance': {
      const copy = maintenanceCopy(decision.locale);
      return new NextResponse(maintenanceHtml(decision.locale, copy), {
        status: 503,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'retry-after': String(decision.retryAfterSeconds),
        },
      });
    }
    case 'indexnow-key':
      return new NextResponse(decision.key, {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=3600',
        },
      });
    case 'not-found': {
      // Same origin and query as the request, so a client navigation's RSC request keeps its
      // cache-busting parameter and stays an RSC request (ADR-0041, ADR-0064).
      const url = request.nextUrl.clone();
      url.pathname = notFoundPagePath(decision.locale);
      return NextResponse.rewrite(url);
    }
    case 'pass':
      return NextResponse.next();
    case 'localize':
      return localize(request);
  }
}

export const config = {
  // Everything except build assets, uploaded media (served by Caddy in production) and the
  // engine's files (ENGINE_ASSETS_PATH; Next.js reads the matcher only as a literal).
  matcher: ['/((?!_next/static/|_next/image|media/|engine/).*)'],
};
