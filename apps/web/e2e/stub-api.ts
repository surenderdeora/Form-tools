/**
 * A stand-in for the API, for the data server only (ADR-0071): it answers the two public reads
 * the web app makes, the settings and the published presets (the fixtures, checked against the
 * public schemas when it starts), and a health route. Started by playwright.config.ts with tsx.
 */
import { createServer } from 'node:http';
import { API_ROUTES } from '@formtools/shared/routes';
import { publicPresetsResponseSchema } from '@formtools/shared/schemas/presets';
import { defaultPublicSettings, publicSettingsSchema } from '@formtools/shared/schemas/settings';
import { E2E_STUB_API_PORT } from './support/constants';
import { FIXTURE_PRESETS } from './support/presets';

const presets = publicPresetsResponseSchema.parse({ presets: FIXTURE_PRESETS });
const settings = publicSettingsSchema.parse({
  ...defaultPublicSettings(),
  publishedPresets: presets.presets.map(({ kind, slug }) => ({ kind, slug })),
});
const BODIES: ReadonlyMap<string, unknown> = new Map<string, unknown>([
  [API_ROUTES.publicSettings, settings],
  [API_ROUTES.publicPresets, presets],
  [API_ROUTES.healthz, { status: 'ok' }],
]);

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://stub');
  const body = request.method === 'GET' ? BODIES.get(pathname) : undefined;
  if (body === undefined) {
    response.writeHead(404, { 'content-type': 'application/problem+json' });
    response.end(JSON.stringify({ title: 'Not Found', status: 404 }));
    return;
  }
  response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}).listen(E2E_STUB_API_PORT, '127.0.0.1');
