/**
 * Rate limits backed by Valkey (AGENTS.md §11, §13). Indian mobile networks put thousands of
 * people behind one carrier-grade NAT address, so public endpoints combine a generous limit per
 * network with a stricter one per visitor (network + user agent) — one busy cyber café or
 * carrier address is never locked out. Limits fail open if Valkey is down (logged), because the
 * site must keep working; admin login adds a database lockout on top (P8).
 */
import type { RequestHandler } from 'express';
import { rateLimit, type Store } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { CACHE_KEYS } from '@formtools/shared/cache-keys';
import { AppError } from '@formtools/shared/errors';
import type { Logger } from '@formtools/shared/server/logger';
import { networkOf } from './client-ip';
import { requestContext } from './context';
import { sendProblem } from './problem';

export interface RateLimitRule {
  /** Unique name; also the Valkey key prefix and the RateLimit policy name. */
  readonly name: string;
  readonly windowMs: number;
  readonly limit: number;
  /** `network`: per IP (IPv6 /56). `visitor`: per network + user agent. */
  readonly scope: 'network' | 'visitor';
}

/** Returns the shared store for a limiter, or undefined for the in-process memory store. */
export type RateLimitStoreFactory = (rule: RateLimitRule) => Store | undefined;

export interface RateLimitDeps {
  readonly storeFor: RateLimitStoreFactory;
  /** Pseudonymizes identities before they are used as keys (raw IPs never reach Valkey). */
  readonly keyer: (...parts: string[]) => string;
  readonly logger: Logger;
}

/** Raw command access (an ioredis client satisfies this structurally). */
export interface CommandClient {
  call(command: string, ...args: string[]): Promise<unknown>;
}

export function valkeyStoreFactory(client: CommandClient): RateLimitStoreFactory {
  return (rule) =>
    new RedisStore({
      prefix: CACHE_KEYS.rateLimitPrefix(rule.name),
      sendCommand: (command: string, ...args: string[]) =>
        client.call(command, ...args) as Promise<RedisReply>,
    });
}

export function createRateLimiter(rule: RateLimitRule, deps: RateLimitDeps): RequestHandler {
  const store = deps.storeFor(rule);
  return rateLimit({
    windowMs: rule.windowMs,
    limit: rule.limit,
    identifier: rule.name,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    passOnStoreError: true,
    ...(store === undefined ? {} : { store }),
    keyGenerator: (req) => {
      const { ip } = requestContext(req);
      const network = ip === null ? 'unknown' : networkOf(ip);
      if (rule.scope === 'network') return deps.keyer(network);
      return deps.keyer(network, req.headers['user-agent'] ?? '');
    },
    handler: (req, res) => {
      const header = Number(res.getHeader('Retry-After'));
      const retryAfterSeconds = Number.isInteger(header) && header >= 0 ? header : undefined;
      deps.logger.info(
        { limiter: rule.name, requestId: requestContext(req).requestId },
        'rate limited',
      );
      sendProblem(req, res, new AppError('RATE_LIMITED', { limiter: rule.name }), {
        ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      });
    },
    logger: {
      error: (error: unknown, message?: string) => {
        deps.logger.warn({ err: error, limiter: rule.name }, message ?? 'rate limit store error');
      },
      warn: (error: unknown, message?: string) => {
        deps.logger.warn({ err: error, limiter: rule.name }, message ?? 'rate limit warning');
      },
    },
  });
}

/** Applies several rules in order (e.g. per network, then per visitor). */
export function rateLimits(rules: readonly RateLimitRule[], deps: RateLimitDeps): RequestHandler[] {
  return rules.map((rule) => createRateLimiter(rule, deps));
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Every limit used by the API, in one place. */
export const RATE_LIMIT_RULES = {
  contact: [
    { name: 'contact-network', windowMs: HOUR, limit: 60, scope: 'network' },
    { name: 'contact-visitor', windowMs: HOUR, limit: 5, scope: 'visitor' },
  ],
  cspReport: [
    { name: 'csp-network', windowMs: MINUTE, limit: 600, scope: 'network' },
    { name: 'csp-visitor', windowMs: MINUTE, limit: 30, scope: 'visitor' },
  ],
  publicRead: [{ name: 'public-read-network', windowMs: MINUTE, limit: 1200, scope: 'network' }],
} as const satisfies Record<string, readonly RateLimitRule[]>;
