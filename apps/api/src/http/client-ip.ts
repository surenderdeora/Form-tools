/**
 * Client address resolution (AGENTS.md §13): the visitor IP comes only from `CF-Connecting-IP`,
 * and only when the TCP peer is one of the configured trusted proxies (Caddy / cloudflared on
 * the internal network). `X-Forwarded-For` is never trusted for identity.
 */
import { createHmac, hkdfSync } from 'node:crypto';
import { BlockList, isIP } from 'node:net';
import { ipKeyGenerator } from 'express-rate-limit';

/** Address ranges behind the Express-style preset names accepted by TRUST_PROXY. */
const PRESET_SUBNETS: Readonly<Record<string, readonly (readonly [string, number])[]>> = {
  loopback: [
    ['127.0.0.0', 8],
    ['::1', 128],
  ],
  linklocal: [
    ['169.254.0.0', 16],
    ['fe80::', 10],
  ],
  uniquelocal: [
    ['10.0.0.0', 8],
    ['172.16.0.0', 12],
    ['192.168.0.0', 16],
    ['fc00::', 7],
  ],
};

function family(address: string): 'ipv4' | 'ipv6' | null {
  const version = isIP(address);
  if (version === 4) return 'ipv4';
  if (version === 6) return 'ipv6';
  return null;
}

/** Strips the IPv4-mapped IPv6 prefix (`::ffff:203.0.113.7` → `203.0.113.7`). */
export function normalizeIp(address: string): string | null {
  const trimmed = address.trim();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(trimmed);
  const candidate = mapped?.[1] ?? trimmed;
  return family(candidate) === null ? null : candidate.toLowerCase();
}

/** Builds a matcher for TRUST_PROXY entries (already validated by the env schema). */
export function createTrustMatcher(entries: readonly string[]): (address: string) => boolean {
  const list = new BlockList();
  for (const entry of entries) {
    const preset = PRESET_SUBNETS[entry];
    if (preset !== undefined) {
      for (const [network, prefix] of preset) {
        list.addSubnet(network, prefix, family(network) ?? 'ipv4');
      }
      continue;
    }
    const [address = '', prefix] = entry.split('/');
    const type = family(address);
    if (type === null) continue;
    if (prefix === undefined) list.addAddress(address, type);
    else list.addSubnet(address, Number(prefix), type);
  }
  return (address) => {
    const normalized = normalizeIp(address);
    if (normalized === null) return false;
    const type = family(normalized);
    return type !== null && list.check(normalized, type);
  };
}

export interface ClientAddress {
  /** Visitor IP (never stored; used for rate limiting and Turnstile only). */
  readonly ip: string | null;
  /** ISO country from Cloudflare (`CF-IPCountry`), or null when unknown. */
  readonly country: string | null;
}

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? undefined : value;
}

export function resolveClientAddress(
  peerAddress: string | undefined,
  headers: Readonly<Record<string, string | string[] | undefined>>,
  isTrustedProxy: (address: string) => boolean,
): ClientAddress {
  const peer = peerAddress === undefined ? null : normalizeIp(peerAddress);
  if (peer === null || !isTrustedProxy(peer)) return { ip: peer, country: null };
  const forwarded = headerValue(headers['cf-connecting-ip']);
  const ip = forwarded === undefined ? peer : (normalizeIp(forwarded) ?? peer);
  const rawCountry = headerValue(headers['cf-ipcountry'])?.trim().toUpperCase();
  // "XX" = unknown and "T1" = Tor in Cloudflare's header; neither is a country.
  const country =
    rawCountry !== undefined && /^[A-Z]{2}$/.test(rawCountry) && rawCountry !== 'XX'
      ? rawCountry
      : null;
  return { ip, country };
}

/**
 * Pseudonymous rate-limit identities: HMAC of the address (IPv6 collapsed to its /56 so one
 * household cannot rotate through its own prefix) — raw IPs never reach Valkey.
 */
export function createClientKeyer(secret: Uint8Array): (...parts: string[]) => string {
  const key = Buffer.from(
    hkdfSync('sha256', secret, Buffer.alloc(0), 'formtools:client-key:v1', 32),
  );
  return (...parts) => {
    const mac = createHmac('sha256', key);
    for (const part of parts) mac.update(part).update('\u0000');
    return mac.digest('base64url').slice(0, 32);
  };
}

/** Network identity used by rate limits: the IP, or its /56 for IPv6. */
export function networkOf(ip: string): string {
  return ipKeyGenerator(ip, 56);
}
