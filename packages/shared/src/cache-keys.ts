/** Every Valkey key used by the system (AGENTS.md §4). All cache keys carry a TTL. */

const NS = 'ft';

export const CACHE_KEYS = {
  publicSettings: `${NS}:cache:public-settings:v1`,
  publicPresets: `${NS}:cache:public-presets:v1`,
  publicContent: `${NS}:cache:public-content:v1`,
  publicGuides: `${NS}:cache:public-guides:v1`,
  redirects: `${NS}:cache:redirects:v1`,
  maintenance: `${NS}:cache:maintenance:v1`,
  session: (tokenHash: string) => `${NS}:session:${tokenHash}`,
  mfaPending: (tokenHash: string) => `${NS}:mfa-pending:${tokenHash}`,
  loginFailures: (subjectHash: string) => `${NS}:auth:failures:${subjectHash}`,
  rateLimitPrefix: (limiter: string) => `${NS}:rl:${limiter}:`,
  analyticsStream: `${NS}:stream:events`,
  analyticsConsumerGroup: 'ingest',
  dailySalt: (day: string) => `${NS}:salt:${day}`,
  liveVisitors: `${NS}:live:visitors`,
  liveVisitor: (visitorHash: string) => `${NS}:live:visitor:${visitorHash}`,
  liveRecentEvents: `${NS}:live:recent`,
  bullPrefix: `${NS}:bull`,
  lock: (name: string) => `${NS}:lock:${name}`,
} as const;

export const CACHE_TTL_SECONDS = {
  publicSettings: 300,
  publicPresets: 300,
  publicContent: 300,
  publicGuides: 300,
  redirects: 60,
  maintenance: 10,
  liveVisitor: 5 * 60,
  liveRecentEvents: 10 * 60,
} as const;

export const LIVE_RECENT_EVENTS_MAX = 50;
