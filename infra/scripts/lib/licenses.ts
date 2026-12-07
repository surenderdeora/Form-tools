/**
 * License policy (AGENTS.md §0.5): every production dependency — which includes everything that
 * can be bundled into the browser — must be permissively licensed. The only exceptions are
 * reviewed ones listed in LICENSE_EXCEPTIONS with their reason (ADR-0036): unmodified,
 * dynamically linked server-side native libraries, font files and build-time data.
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
  /** A package name, or a name prefix ending in `*` for a family of platform binaries. */
  readonly packages: string;
  /** The exact license strings reviewed; any other license must be reviewed again. */
  readonly licenses: readonly string[];
  readonly reason: string;
}

/** Reviewed production exceptions (ADR-0036). */
export const LICENSE_EXCEPTIONS: readonly LicenseException[] = [
  {
    packages: '@fontsource-variable/inter',
    licenses: ['OFL-1.1'],
    reason:
      'Font files, not code: self-hosted web font served to browsers. The SIL Open Font License 1.1 allows embedding and redistribution with any software; the license text ships with the package.',
  },
  {
    packages: '@fontsource-variable/noto-sans-devanagari',
    licenses: ['OFL-1.1'],
    reason:
      'Font files, not code: self-hosted web font for Hindi pages. The SIL Open Font License 1.1 allows embedding and redistribution with any software; the license text ships with the package.',
  },
  {
    packages: '@img/sharp-*',
    licenses: ['LGPL-3.0-or-later', 'Apache-2.0 AND LGPL-3.0-or-later'],
    reason:
      'Prebuilt libvips for sharp, used only on servers (Next.js image optimizer, API media pipeline). Unmodified and dynamically linked, which AGENTS.md §0.5 allows; never sent to browsers.',
  },
  {
    packages: 'caniuse-lite',
    licenses: ['CC-BY-4.0'],
    reason:
      'Browser-support data read by Browserslist during builds; never sent to browsers. Attribution: Can I use data by Alexis Deveria (caniuse.com), CC BY 4.0.',
  },
];

const reportPackageSchema = z.object({
  name: z.string().min(1),
  versions: z.array(z.string()),
  license: z.string(),
  paths: z.array(z.string()).optional(),
  homepage: z.string().optional(),
});

/** Output of `pnpm -r licenses list --json` (packages grouped by license). */
export const licenseReportSchema = z.record(z.string(), z.array(reportPackageSchema));
export type LicenseReport = z.infer<typeof licenseReportSchema>;

export interface PackageLicense {
  readonly name: string;
  readonly versions: readonly string[];
  readonly license: string;
  /**
   * Native binaries published per operating system or CPU (`os`/`cpu`/`libc` in their
   * package.json). Each machine installs only its own, so they are listed separately.
   */
  readonly platformSpecific: boolean;
}

/**
 * @param isPlatformSpecific tells from a package's install paths whether it is a per-platform
 *   binary (the script reads its package.json; tests pass a stub).
 */
export function flattenReport(
  report: LicenseReport,
  isPlatformSpecific: (paths: readonly string[]) => boolean = () => false,
): PackageLicense[] {
  const packages: PackageLicense[] = [];
  for (const group of Object.values(report)) {
    for (const entry of group) {
      packages.push({
        name: entry.name,
        versions: [...entry.versions].sort(),
        license: entry.license,
        platformSpecific: isPlatformSpecific(entry.paths ?? []),
      });
    }
  }
  return packages.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** The reviewed exception covering this package and its exact license, if any. */
export function exceptionFor(
  pkg: Pick<PackageLicense, 'name' | 'license'>,
  exceptions: readonly LicenseException[] = LICENSE_EXCEPTIONS,
): LicenseException | undefined {
  return exceptions.find((exception) => {
    const matchesName = exception.packages.endsWith('*')
      ? pkg.name.startsWith(exception.packages.slice(0, -1))
      : pkg.name === exception.packages;
    return matchesName && exception.licenses.includes(pkg.license);
  });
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
  exceptions: readonly LicenseException[] = LICENSE_EXCEPTIONS,
): PackageLicense[] {
  return production.filter(
    (pkg) => !isLicenseAllowed(pkg.license) && exceptionFor(pkg, exceptions) === undefined,
  );
}

function table(packages: readonly PackageLicense[]): string[] {
  const rows = packages.map(
    (pkg) => `| ${pkg.name} | ${pkg.versions.join(', ')} | ${pkg.license} |`,
  );
  return ['| Package | Version | License |', '| --- | --- | --- |', ...rows];
}

/**
 * Heading of the last inventory section. It lists the per-platform binaries of the machine that
 * generated the file, so the staleness check ignores it (see `comparableInventory`).
 */
export const PLATFORM_SECTION_HEADING = '## Platform-specific binaries';

/** Deterministic THIRD_PARTY_LICENSES.md content. */
export function renderInventory(
  production: readonly PackageLicense[],
  development: readonly PackageLicense[],
  exceptions: readonly LicenseException[] = LICENSE_EXCEPTIONS,
): string {
  const key = (pkg: PackageLicense) => `${pkg.name}@${pkg.versions.join()}`;
  const productionKeys = new Set(production.map(key));
  const devOnly = development.filter((pkg) => !productionKeys.has(key(pkg)));
  const portable = (packages: readonly PackageLicense[]) =>
    packages.filter((pkg) => !pkg.platformSpecific);
  const platformRows = [
    ...production.map((pkg) => ({ pkg, scope: 'production' })),
    ...devOnly.map((pkg) => ({ pkg, scope: 'development' })),
  ]
    .filter(({ pkg }) => pkg.platformSpecific)
    .sort((a, b) => a.pkg.name.localeCompare(b.pkg.name, 'en'))
    .map(
      ({ pkg, scope }) =>
        `| ${pkg.name} | ${pkg.versions.join(', ')} | ${pkg.license} | ${scope} |`,
    );
  const exceptionRows = [...exceptions]
    .sort((a, b) => a.packages.localeCompare(b.packages, 'en'))
    .map(
      (exception) =>
        `| ${exception.packages} | ${exception.licenses.join('; ')} | ${exception.reason} |`,
    );
  const lines = [
    '# Third-party licenses',
    '',
    'Generated by `pnpm licenses:write` from the installed dependency tree; do not edit by hand. CI enforces the license policy on every pull request and regenerates this file on `main` after merges.',
    '',
    `Policy (AGENTS.md §0.5): production dependencies — including everything bundled into the browser — use one of ${[...ALLOWED_LICENSES].sort().join(', ')}. The only exceptions are the reviewed ones listed below (ADR-0036). Development-only tools are not shipped and are listed for completeness.`,
    '',
    '## Reviewed exceptions',
    '',
    ...(exceptionRows.length === 0
      ? ['None.']
      : ['| Packages | Licenses | Reason |', '| --- | --- | --- |', ...exceptionRows]),
    '',
    `## Production dependencies (${String(portable(production).length)})`,
    '',
    ...table(portable(production)),
    '',
    `## Development-only dependencies (${String(portable(devOnly).length)})`,
    '',
    ...table(portable(devOnly)),
    '',
    PLATFORM_SECTION_HEADING,
    '',
    'Native builds published per operating system and CPU. Each machine installs only its own, so this list shows the platform that generated the file (Linux on CI). The policy check covers the binaries of every platform it runs on.',
    '',
    ...(platformRows.length === 0
      ? ['None.']
      : ['| Package | Version | License | Scope |', '| --- | --- | --- | --- |', ...platformRows]),
    '',
  ];
  return lines.join('\n');
}

/** The inventory without its platform-specific section, with normalized line endings. */
export function comparableInventory(inventory: string): string {
  const normalized = inventory.replaceAll('\r\n', '\n');
  const start = normalized.indexOf(`\n${PLATFORM_SECTION_HEADING}\n`);
  return start === -1 ? normalized : normalized.slice(0, start + 1);
}
