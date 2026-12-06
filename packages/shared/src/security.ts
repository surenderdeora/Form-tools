/**
 * Security header values shared by every server (AGENTS.md §14). The API sets them with helmet,
 * the web app from next.config/proxy.ts, Caddy for media files — all from these constants.
 */

/** HSTS: two years, include subdomains (preload is an owner decision, see docs/SECURITY.md). */
export const HSTS_MAX_AGE_SECONDS = 2 * 365 * 24 * 60 * 60;
export const HSTS_HEADER_VALUE = `max-age=${String(HSTS_MAX_AGE_SECONDS)}; includeSubDomains`;

export const REFERRER_POLICY = 'strict-origin-when-cross-origin';

export const CROSS_ORIGIN_OPENER_POLICY = 'same-origin-allow-popups';

/** Camera is allowed for the site itself (mobile photo capture); everything else is off. */
export const PERMISSIONS_POLICY = [
  'camera=(self)',
  'microphone=()',
  'geolocation=()',
  'payment=()',
  'usb=()',
].join(', ');

/** A Content-Security-Policy as directive name → source list. */
export type CspDirectives = Readonly<Record<string, readonly string[]>>;

/** Policy for JSON API responses: nothing may load, frame or submit anywhere. */
export const API_CSP_DIRECTIVES: CspDirectives = {
  'default-src': ["'none'"],
  'frame-ancestors': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
};

/** The header value (`name source source; name source`). */
export function serializeCsp(directives: CspDirectives): string {
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...sources].join(' '))
    .join('; ');
}

/**
 * Parses a header value back into directives (names lower-cased, empty entries skipped). Header
 * formatting differs between servers, so tests compare policies with this instead of strings.
 */
export function parseCsp(header: string): Record<string, string[]> {
  const directives: Record<string, string[]> = {};
  for (const directive of header.split(';')) {
    const [name, ...sources] = directive.trim().split(/\s+/);
    if (name === undefined || name === '') continue;
    directives[name.toLowerCase()] = sources;
  }
  return directives;
}

/** Headers every HTML or JSON response carries (CSP is added per surface). */
export const BASELINE_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Strict-Transport-Security': HSTS_HEADER_VALUE,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': REFERRER_POLICY,
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': PERMISSIONS_POLICY,
  'Cross-Origin-Opener-Policy': CROSS_ORIGIN_OPENER_POLICY,
};
