import { renderEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

/** Liveness for the container healthcheck: the server answers and its environment is valid. */
export function GET(): Response {
  return Response.json(
    { status: 'ok', version: renderEnv().APP_VERSION },
    { headers: { 'cache-control': 'no-store' } },
  );
}
