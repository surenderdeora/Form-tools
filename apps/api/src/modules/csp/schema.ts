/**
 * CSP violation reports in both browser formats: legacy `report-uri` (`application/csp-report`,
 * one `csp-report` object) and the Reporting API (`application/reports+json`, an array).
 */
import { z } from 'zod';

const text = (max: number) => z.string().max(max);
const count = z.number().int().nonnegative();

export const legacyCspReportSchema = z.object({
  'csp-report': z.object({
    'document-uri': text(4096).optional(),
    'blocked-uri': text(4096).optional(),
    'violated-directive': text(512).optional(),
    'effective-directive': text(512).optional(),
    disposition: z.enum(['enforce', 'report']).optional(),
    'source-file': text(4096).optional(),
    'line-number': count.optional(),
    'column-number': count.optional(),
    'status-code': count.optional(),
  }),
});

export const reportingApiReportsSchema = z
  .array(
    z.object({
      type: text(64),
      url: text(4096).optional(),
      body: z
        .object({
          documentURL: text(4096).optional(),
          blockedURL: text(4096).optional(),
          effectiveDirective: text(512).optional(),
          disposition: z.enum(['enforce', 'report']).optional(),
          sourceFile: text(4096).optional(),
          lineNumber: count.optional(),
          columnNumber: count.optional(),
          statusCode: count.optional(),
        })
        .optional(),
    }),
  )
  .min(1)
  .max(50);

export const cspReportBodySchema = z.union([legacyCspReportSchema, reportingApiReportsSchema]);
export type CspReportBody = z.infer<typeof cspReportBodySchema>;

/** One violation in a normalized, log-safe shape. */
export interface CspViolation {
  readonly directive: string;
  readonly blocked: string;
  readonly document: string;
  readonly source: string | null;
  readonly line: number | null;
  readonly column: number | null;
  readonly disposition: 'enforce' | 'report';
}
