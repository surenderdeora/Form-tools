/**
 * Everything the HTTP app needs, created once at boot (main.ts) or by tests. Modules receive
 * only what they use; nothing reads process.env after boot.
 */
import type { ApiEnv } from '@formtools/config/env';
import type { Database } from '@formtools/db';
import type { Logger } from '@formtools/shared/server/logger';
import type { RateLimitStoreFactory } from './http/rate-limit';
import type { JsonCache } from './infra/cache';
import type { SecretBox } from './infra/crypto';
import type { TurnstileClient } from './modules/contact/turnstile';

export type AppEnv = Pick<ApiEnv, 'NODE_ENV' | 'SITE_URL' | 'APP_VERSION' | 'TRUST_PROXY'>;

export interface DependencyProbes {
  /** Each probe resolves when the dependency answers, and rejects otherwise. */
  readonly database: () => Promise<void>;
  readonly valkey: () => Promise<void>;
}

export interface AppDeps {
  readonly env: AppEnv;
  readonly logger: Logger;
  readonly db: Database;
  readonly cache: JsonCache;
  readonly secretBox: SecretBox;
  readonly rateLimitStore: RateLimitStoreFactory;
  /** HMAC pseudonymizer for rate-limit identities (see http/client-ip.ts). */
  readonly clientKeyer: (...parts: string[]) => string;
  readonly probes: DependencyProbes;
  readonly turnstile: TurnstileClient;
}
