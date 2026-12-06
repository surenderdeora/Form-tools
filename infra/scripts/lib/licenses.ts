/**
 * License policy (AGENTS.md §0.5): every production dependency — which includes everything that
 * can be bundled into the browser — must be permissively licensed. The only exceptions are
 * reviewed, server-only native libraries listed in LICENSE_EXCEPTIONS with their reason.
 */
import { z } from 'zod';

export const ALLOWED_LICENSES: ReadonlySet<string> = new Set([
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MIT-0',
  'Unlicense',
]);

export interface LicenseException {
  /** The exact license string reviewed; a changed license must be reviewed again. */
  readonly license: string;
  readonly reason: string;
}

/** Reviewed production exceptions (server-only, unmodified, dynamically linked). */
export const LICENSE_EXCEPTIONS: Readonly<Record<string, LicenseException>> = {};

const reportPackageSchema = z.object({
  name: z.string().min(1),
  versions: z.array(z.string()),
  license: z.string(),
  homepage: z.string().optional(),
});

/** Output of `pnpm -r licenses list --json` (packages grouped by license). */
export const licenseReportSchema = z.record(z.string(), z.array(reportPackageSchema));
export type LicenseReport = z.infer<typeof licenseReportSchema>;

export interface PackageLicense {
  readonly name: string;
  readonly versions: readonly string[];
  readonly license: string;
}

export function flattenReport(report: LicenseReport): PackageLicense[] {
  const packages: PackageLicense[] = [];
  for (const group of Object.values(report)) {
    for (const entry of group) {
      packages.push({
        name: entry.name,
        versions: [...entry.versions].sort(),
        license: entry.license,
      });
    }
  }
  return packages.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

type Token = '(' | ')' | 'AND' | 'OR' | 'WITH' | { readonly id: string };

function tokenize(expression: string): Token[] | null {
  const tokens: Token[] = [];
  for (const part of expression.replaceAll('(', ' ( ').replaceAll(')', ' ) ').split(/\s+/)) {
    if (part === '') continue;
    if (part === '(' || part === ')' || part === 'AND' || part === 'OR' || part === 'WITH') {
      tokens.push(part);
    } else if (/^[A-Za-z0-9.+-]+$/.test(part)) {
      tokens.push({ id: part });
    } else {
      return null;
    }
  }
  return tokens;
}

/**
 * Evaluates an SPDX license expression: `A OR B` passes if either is allowed, `A AND B` only if
 * both are, `A WITH exception` is judged by `A`. Anything unparseable fails closed.
 */
export function isLicenseAllowed(expression: string, allowed = ALLOWED_LICENSES): boolean {
  const tokens = tokenize(expression);
  if (tokens === null || tokens.length === 0) return false;
  let position = 0;

  function atom(): boolean | null {
    const token = tokens?.[position];
    if (token === '(') {
      position += 1;
      const value = orExpression();
      if (tokens?.[position] !== ')') return null;
      position += 1;
      return value;
    }
    if (token === undefined || typeof token === 'string') return null;
    position += 1;
    if (tokens?.[position] === 'WITH') {
      const exception = tokens[position + 1];
      if (exception === undefined || typeof exception === 'string') return null;
      position += 2;
    }
    return allowed.has(token.id) || allowed.has(token.id.replace(/\+$/, ''));
  }

  function andExpression(): boolean | null {
    let value = atom();
    while (value !== null && tokens?.[position] === 'AND') {
      position += 1;
      const next = atom();
      value = next === null ? null : value && next;
    }
    return value;
  }

  function orExpression(): boolean | null {
    let value = andExpression();
    while (value !== null && tokens?.[position] === 'OR') {
      position += 1;
      const next = andExpression();
      value = next === null ? null : value || next;
    }
    return value;
  }

  const result = orExpression();
  return result === true && position === tokens.length;
}

export function findViolations(
  production: readonly PackageLicense[],
  exceptions: Readonly<Record<string, LicenseException>> = LICENSE_EXCEPTIONS,
): PackageLicense[] {
  return production.filter(
    (pkg) => !isLicenseAllowed(pkg.license) && exceptions[pkg.name]?.license !== pkg.license,
  );
}

function table(packages: readonly PackageLicense[]): string[] {
  const rows = packages.map(
    (pkg) => `| ${pkg.name} | ${pkg.versions.join(', ')} | ${pkg.license} |`,
  );
  return ['| Package | Version | License |', '| --- | --- | --- |', ...rows];
}

/** Deterministic THIRD_PARTY_LICENSES.md content. */
export function renderInventory(
  production: readonly PackageLicense[],
  development: readonly PackageLicense[],
  exceptions: Readonly<Record<string, LicenseException>> = LICENSE_EXCEPTIONS,
): string {
  const productionKeys = new Set(production.map((pkg) => `${pkg.name}@${pkg.versions.join()}`));
  const devOnly = development.filter(
    (pkg) => !productionKeys.has(`${pkg.name}@${pkg.versions.join()}`),
  );
  const exceptionRows = Object.entries(exceptions)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(([name, exception]) => `| ${name} | ${exception.license} | ${exception.reason} |`);
  const lines = [
    '# Third-party licenses',
    '',
    'Generated by `pnpm licenses:write` from the installed dependency tree; do not edit by hand. CI enforces the license policy on every pull request and regenerates this file on `main` after merges.',
    '',
    `Policy (AGENTS.md §0.5): production dependencies — including everything bundled into the browser — use one of ${[...ALLOWED_LICENSES].sort().join(', ')}. The only exceptions are reviewed, server-only native libraries listed below. Development-only tools are not shipped and are listed for completeness.`,
    '',
    '## Reviewed exceptions',
    '',
    ...(exceptionRows.length === 0
      ? ['None.']
      : ['| Package | License | Reason |', '| --- | --- | --- |', ...exceptionRows]),
    '',
    `## Production dependencies (${String(production.length)})`,
    '',
    ...table(production),
    '',
    `## Development-only dependencies (${String(devOnly.length)})`,
    '',
    ...table(devOnly),
    '',
  ];
  return lines.join('\n');
}
