/**
 * Records CSP violation reports (AGENTS.md §14) as structured log lines. URLs are reduced to
 * origin + path (query strings and fragments can carry personal data) and capped in length.
 */
import type { Logger } from '@formtools/shared/server/logger';
import type { CspReportBody, CspViolation } from './schema';

/** At most this many violations are taken from one request. */
export const MAX_VIOLATIONS_PER_REQUEST = 20;
const MAX_URL_LENGTH = 200;

/** CSP keywords that appear instead of URLs (e.g. "inline", "eval", "data"). */
const KEYWORD = /^[a-z][a-z-]{0,39}$/;

export function sanitizeReportUrl(value: string | undefined): string {
  if (value === undefined || value === '') return '(none)';
  if (KEYWORD.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return url.protocol.slice(0, -1);
    return `${url.origin}${url.pathname}`.slice(0, MAX_URL_LENGTH);
  } catch {
    return '(invalid)';
  }
}

export function normalizeCspReport(body: CspReportBody): CspViolation[] {
  if (!Array.isArray(body)) {
    const report = body['csp-report'];
    return [
      {
        directive: report['effective-directive'] ?? report['violated-directive'] ?? '(unknown)',
        blocked: sanitizeReportUrl(report['blocked-uri']),
        document: sanitizeReportUrl(report['document-uri']),
        source:
          report['source-file'] === undefined ? null : sanitizeReportUrl(report['source-file']),
        line: report['line-number'] ?? null,
        column: report['column-number'] ?? null,
        disposition: report.disposition ?? 'enforce',
      },
    ];
  }
  return body
    .filter((entry) => entry.type === 'csp-violation' && entry.body !== undefined)
    .slice(0, MAX_VIOLATIONS_PER_REQUEST)
    .map((entry) => {
      const report = entry.body ?? {};
      return {
        directive: report.effectiveDirective ?? '(unknown)',
        blocked: sanitizeReportUrl(report.blockedURL),
        document: sanitizeReportUrl(report.documentURL ?? entry.url),
        source: report.sourceFile === undefined ? null : sanitizeReportUrl(report.sourceFile),
        line: report.lineNumber ?? null,
        column: report.columnNumber ?? null,
        disposition: report.disposition ?? 'enforce',
      };
    });
}

export function createCspReportService(logger: Logger) {
  return {
    record(body: CspReportBody, requestId: string): number {
      const violations = normalizeCspReport(body);
      for (const violation of violations) {
        // Enforced violations block something on the page; report-only ones are monitoring.
        const level = violation.disposition === 'enforce' ? 'warn' : 'info';
        logger[level]({ csp: violation, requestId }, 'csp violation');
      }
      return violations.length;
    },
  };
}
export type CspReportService = ReturnType<typeof createCspReportService>;
