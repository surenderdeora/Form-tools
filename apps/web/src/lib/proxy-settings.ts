/**
 * Settings that proxy.ts needs on every request (maintenance mode, the IndexNow key, the pages of
 * published presets). They are kept
 * in memory and refreshed in the background, so requests never wait on the API except the very
 * first one after boot. When the API is unreachable the last known value stays in use; before
 * the first success the site runs normally (fail-open: analytics or API outages never take the
 * public site down, AGENTS.md §15).
 */
import { createHttpClient } from '@formtools/shared/http';
import { API_ROUTES, presetPath } from '@formtools/shared/routes';
import { publicSettingsSchema, type PublicSettings } from '@formtools/shared/schemas/settings';
import { renderEnv } from './env';

export interface ProxySettings {
  readonly maintenance: { readonly enabled: boolean; readonly retryAfterSeconds: number };
  readonly indexNowKey: string | null;
  /** Locale-neutral paths of the published presets' pages; other preset paths are 404s. */
  readonly presetPages: ReadonlySet<string>;
}

/** What the proxy keeps of the public settings. */
export function proxySettingsOf(settings: PublicSettings): ProxySettings {
  return {
    maintenance: settings.maintenance,
    indexNowKey: settings.seo.indexNowKey,
    presetPages: new Set(
      settings.publishedPresets.map((preset) => presetPath(preset.kind, preset.slug)),
    ),
  };
}

export const PROXY_SETTINGS_TTL_MS = 10_000;

export interface ProxySettingsCache {
  /** Last known settings, or null when they have never been loaded. */
  get(): Promise<ProxySettings | null>;
}

export function createProxySettingsCache(
  load: () => Promise<ProxySettings>,
  now: () => number = Date.now,
): ProxySettingsCache {
  let value: ProxySettings | null = null;
  let checkedAt = Number.NEGATIVE_INFINITY;
  let attempted = false;
  let inflight: Promise<void> | null = null;

  function refresh(): Promise<void> {
    inflight ??= load()
      .then(
        (loaded) => {
          value = loaded;
        },
        () => {
          // Keep the last known value; the next attempt happens after the TTL.
        },
      )
      .finally(() => {
        checkedAt = now();
        attempted = true;
        inflight = null;
      });
    return inflight;
  }

  return {
    async get() {
      if (now() - checkedAt < PROXY_SETTINGS_TTL_MS) return value;
      if (!attempted) {
        await refresh();
        return value;
      }
      void refresh();
      return value;
    },
  };
}

async function loadFromApi(): Promise<ProxySettings> {
  const client = createHttpClient({
    name: 'api:proxy-settings',
    baseUrl: renderEnv().API_INTERNAL_URL,
    timeoutMs: 1_500,
    retries: 0,
  });
  return proxySettingsOf(
    await client.json({ url: API_ROUTES.publicSettings }, publicSettingsSchema),
  );
}

export const proxySettings: ProxySettingsCache = createProxySettingsCache(loadFromApi);
