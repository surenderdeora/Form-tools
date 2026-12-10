/**
 * License policy (AGENTS.md §0.5): every production dependency — which includes everything that
 * can be bundled into the browser — must be permissively licensed. The only exceptions are
 * reviewed ones listed in LICENSE_EXCEPTIONS with their reason (ADR-0036, ADR-0047): unmodified,
 * dynamically linked server-side native libraries, font files, build-time data and the unmodified
 * server-side image renderer compiled into Next.js (next/og). Code that an installed package
 * ships compiled in is checked as well (COMPILED_FOLDERS, BUNDLES).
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
  // ADR-0050: permissive (OSI-approved); pako, which pdf-lib and UPNG.js use, is a port of zlib.
  'Zlib',
]);

export interface LicenseException {
  /** A package name, or a name prefix ending in `*` for a family of platform binaries. */
  readonly packages: string;
  /** The exact license strings reviewed; any other license must be reviewed again. */
  readonly licenses: readonly string[];
  readonly reason: string;
}

/** Reviewed production exceptions (ADR-0036, ADR-0047). */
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
  {
    packages: '@vercel/og',
    licenses: ['MPL-2.0'],
    reason:
      'Compiled into next as next/og, which AGENTS.md §8 asks for: draws the share image and app icons on the server; never sent to browsers (ADR-0047). Used unmodified. MPL-2.0 is file-level copyleft: it does not extend to the rest of the site, and the source of these files stays available from npm.',
  },
  {
    packages: '@resvg/resvg-wasm',
    licenses: ['MPL-2.0'],
    reason:
      'Part of next/og (see @vercel/og): turns the generated SVG into a PNG on the server. Unmodified and server-only.',
  },
  {
    packages: 'satori',
    licenses: ['MPL-2.0'],
    reason:
      'Part of next/og (see @vercel/og): lays the image out as SVG on the server. Unmodified and server-only.',
  },
  {
    packages: 'Geist',
    licenses: ['OFL-1.1'],
    reason:
      'Font file, not code: next/og draws image text with Geist Regular on the server. The SIL Open Font License 1.1 allows embedding and redistribution with any software.',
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

/** Install folders of a package in a license report (one per installed version). */
export function installPaths(report: LicenseReport, name: string): string[] {
  return Object.values(report)
    .flat()
    .filter((entry) => entry.name === name)
    .flatMap((entry) => entry.paths ?? []);
}

/**
 * Installed packages that ship other packages compiled in (`pnpm licenses list` sees only the
 * outer package). The check reads every manifest in the folder (ADR-0047).
 */
export const COMPILED_FOLDERS = [{ package: 'next', folder: 'dist/compiled' }] as const;

/** A package compiled into an installed one, as its manifest there describes it. */
export interface CompiledPackage {
  readonly name: string;
  readonly version: string | null;
  /**
   * `null` when the compiled manifest declares none (Next.js's own React builds, for example):
   * listed as such and covered by the review of the package that ships it.
   */
  readonly license: string | null;
  /** The manifest's folder, relative to the package that ships it. */
  readonly location: string;
}

const compiledManifestSchema = z.object({
  name: z.string().min(1),
  version: z.string().optional(),
  license: z.unknown().optional(),
});

/** The package a compiled manifest describes, or `null` for a manifest without a name. */
export function compiledPackageFrom(manifest: unknown, location: string): CompiledPackage | null {
  const parsed = compiledManifestSchema.safeParse(manifest);
  if (!parsed.success) return null;
  const { name, version, license } = parsed.data;
  return {
    name,
    version: version ?? null,
    license: typeof license === 'string' ? license : null,
    location,
  };
}

/** A component of a bundle inside an installed package. */
export interface BundledComponent {
  readonly name: string;
  /** `null` when the bundle does not record it. */
  readonly version: string | null;
  readonly license: string;
  /** Whether the bundle's scripts contain it as code (esbuild marks each module with its path). */
  readonly code: boolean;
  /**
   * Its files shipped beside the scripts (WebAssembly, fonts, data), by name or as `*.<ending>`
   * for every file of the folder with that ending.
   */
  readonly files: readonly string[];
}

/**
 * A folder of an installed package whose manifest covers only the outer package: a single-file
 * bundle inside a compiled folder, or data files the site serves. The components inside are
 * listed here and the check compares them with the installed folder.
 */
export interface Bundle {
  readonly package: string;
  readonly folder: string;
  readonly purpose: string;
  readonly components: readonly BundledComponent[];
}

/** Reviewed for next 16.5.0 (ADR-0047); the check fails when the bundle stops matching. */
export const BUNDLES: readonly Bundle[] = [
  {
    package: 'next',
    folder: 'dist/compiled/@vercel/og',
    purpose: 'next/og: draws the share image and app icons on the server (ADR-0047).',
    components: [
      {
        name: '@resvg/resvg-wasm',
        version: '2.4.1',
        license: 'MPL-2.0',
        code: true,
        files: ['resvg.wasm'],
      },
      {
        name: '@shuding/opentype.js',
        version: '1.4.0-beta.0',
        license: 'MIT',
        code: true,
        files: [],
      },
      { name: 'base64-js', version: '0.0.8', license: 'MIT', code: true, files: [] },
      { name: 'camelize', version: '1.0.1', license: 'MIT', code: true, files: [] },
      { name: 'color-name', version: '1.1.4', license: 'MIT', code: true, files: [] },
      { name: 'css-background-parser', version: '0.1.0', license: 'MIT', code: true, files: [] },
      { name: 'css-box-shadow', version: '1.0.0-3', license: 'MIT', code: true, files: [] },
      { name: 'css-color-keywords', version: '1.0.0', license: 'ISC', code: true, files: [] },
      { name: 'css-gradient-parser', version: '0.0.17', license: 'MIT', code: true, files: [] },
      { name: 'css-to-react-native', version: '3.2.0', license: 'MIT', code: true, files: [] },
      { name: 'escape-html', version: '1.0.3', license: 'MIT', code: true, files: [] },
      {
        name: 'Geist',
        version: '1.800',
        license: 'OFL-1.1',
        code: false,
        files: ['Geist-Regular.ttf'],
      },
      { name: 'hex-rgb', version: '4.3.0', license: 'MIT', code: true, files: [] },
      { name: 'linebreak', version: '1.1.0', license: 'MIT', code: true, files: [] },
      { name: 'parse-css-color', version: '0.2.1', license: 'MIT', code: true, files: [] },
      { name: 'postcss-value-parser', version: '4.2.0', license: 'MIT', code: true, files: [] },
      { name: 'satori', version: '0.29.0', license: 'MPL-2.0', code: true, files: [] },
      { name: 'tiny-inflate', version: '1.0.3', license: 'MIT', code: true, files: [] },
      { name: 'unicode-trie', version: '2.0.0', license: 'MIT', code: true, files: [] },
      { name: 'yoga-layout', version: null, license: 'MIT', code: false, files: ['yoga.wasm'] },
    ],
  },
  // Reviewed for pdfjs-dist 6.5.438 (ADR-0059): the folders apps/web/scripts/engine-assets.ts
  // copies to /engine/. Each decoder is compiled together with pdf.js's wrapper around it, into
  // the WebAssembly file and into a JavaScript fallback for browsers without WebAssembly.
  {
    package: 'pdfjs-dist',
    folder: 'wasm',
    purpose:
      'Image decoders pdf.js loads while drawing PDF pages: JPEG 2000 (OpenJPEG), JBIG2 (PDFium) and ICC colour profiles (qcms), served under /engine/ (ADR-0059). QuickJS runs only PDF scripts, which stay off, so the site does not serve it.',
    components: [
      {
        name: 'OpenJPEG',
        version: null,
        license: 'BSD-2-Clause',
        code: false,
        files: ['openjpeg.wasm'],
      },
      {
        name: 'pdf.js OpenJPEG wrapper',
        version: null,
        license: 'BSD-2-Clause',
        code: false,
        files: ['openjpeg.wasm'],
      },
      {
        name: 'PDFium JBIG2 decoder',
        version: null,
        license: 'BSD-3-Clause',
        code: false,
        files: ['jbig2.wasm'],
      },
      {
        name: 'pdf.js JBIG2 wrapper',
        version: null,
        license: 'Apache-2.0',
        code: false,
        files: ['jbig2.wasm'],
      },
      { name: 'qcms', version: null, license: 'MIT', code: false, files: ['qcms_bg.wasm'] },
      {
        name: 'pdf.js qcms wrapper',
        version: null,
        license: 'MIT',
        code: false,
        files: ['qcms_bg.wasm'],
      },
      {
        name: 'QuickJS (not served)',
        version: null,
        license: 'MIT',
        code: false,
        files: ['quickjs-eval.wasm'],
      },
      {
        name: 'pdf.js QuickJS wrapper (not served)',
        version: null,
        license: 'MIT',
        code: false,
        files: ['quickjs-eval.wasm'],
      },
    ],
  },
  {
    package: 'pdfjs-dist',
    folder: 'cmaps',
    purpose:
      'Character maps pdf.js uses to draw text in Chinese, Japanese and Korean fonts that a PDF does not embed, served under /engine/ (ADR-0059).',
    components: [
      {
        name: 'Adobe CMap resources',
        version: null,
        license: 'BSD-3-Clause',
        code: false,
        files: ['*.bcmap'],
      },
    ],
  },
  {
    package: 'pdfjs-dist',
    folder: 'iccs',
    purpose:
      'The colour profile pdf.js uses for CMYK colours and images, served under /engine/ (ADR-0059).',
    components: [
      {
        name: 'CGATS001Compat-v2-micro',
        version: null,
        license: 'CC0-1.0',
        code: false,
        files: ['CGATS001Compat-v2-micro.icc'],
      },
    ],
  },
];

/**
 * esbuild writes `// node_modules/.pnpm/<folder>/node_modules/<name>/<file>` above each module it
 * bundles; pnpm's folder is `<name>@<version>` with `/` written as `+`, and `_<peers>` after it
 * when peer dependencies differ.
 */
const MODULE_PATH_COMMENT = /^[ \t]*\/\/ node_modules\/\.pnpm\/([^/\s]+)\/node_modules\//gmu;

/** `name@version` of every module a bundled script marks, sorted. */
export function modulesMarkedIn(source: string): string[] {
  const found = new Set<string>();
  for (const [, folder = ''] of source.matchAll(MODULE_PATH_COMMENT)) {
    const at = folder.indexOf('@', 1);
    if (at === -1) continue;
    const [version = ''] = folder.slice(at + 1).split('_');
    found.add(`${folder.slice(0, at).replace('+', '/')}@${version}`);
  }
  return [...found].sort();
}

/** What the installed bundle holds: marked modules and the files beside its scripts. */
export interface BundleContents {
  readonly modules: readonly string[];
  readonly files: readonly string[];
}

/** Whether a listed file (a name, or `*.<ending>` for any file of the folder) names `file`. */
function listsFile(listed: string, file: string): boolean {
  return listed.startsWith('*.')
    ? !file.includes('/') && file.endsWith(listed.slice(1))
    : listed === file;
}

/** Differences between a reviewed bundle and the installed one; empty when they match. */
export function bundleDrift(bundle: Bundle, contents: BundleContents): string[] {
  const listedModules = new Set(
    bundle.components
      .filter((component) => component.code)
      .map((component) => `${component.name}@${component.version ?? ''}`),
  );
  const listedFiles = new Set(bundle.components.flatMap((component) => component.files));
  const foundModules = new Set(contents.modules);
  const foundFiles = new Set(contents.files);
  const where = `${bundle.package}/${bundle.folder}`;
  return [
    ...[...foundModules]
      .filter((module) => !listedModules.has(module))
      .map((module) => `${where} bundles ${module}, which is not reviewed`),
    ...[...listedModules]
      .filter((module) => !foundModules.has(module))
      .map((module) => `${where} no longer bundles ${module}`),
    ...[...foundFiles]
      .filter((file) => ![...listedFiles].some((listed) => listsFile(listed, file)))
      .map((file) => `${where} ships ${file}, which is not reviewed`),
    ...[...listedFiles]
      .filter((listed) => ![...foundFiles].some((file) => listsFile(listed, file)))
      .map((file) => `${where} no longer ships ${file}`),
  ].sort();
}

/** Compiled packages and bundled components whose license is outside the policy. */
export function findCompiledViolations(
  compiled: readonly CompiledPackage[],
  bundles: readonly Bundle[] = BUNDLES,
  exceptions: readonly LicenseException[] = LICENSE_EXCEPTIONS,
): string[] {
  const outside = (name: string, license: string) =>
    !isLicenseAllowed(license) && exceptionFor({ name, license }, exceptions) === undefined;
  return [
    ...compiled
      .filter((pkg) => pkg.license !== null && outside(pkg.name, pkg.license))
      .map((pkg) => `${pkg.name}@${pkg.version ?? '?'} (${pkg.location}): ${pkg.license ?? ''}`),
    ...bundles.flatMap((bundle) =>
      bundle.components
        .filter((component) => outside(component.name, component.license))
        .map(
          (component) =>
            `${component.name}@${component.version ?? '?'} (${bundle.package}/${bundle.folder}): ${component.license}`,
        ),
    ),
  ];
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

/** What installed packages ship compiled in (see COMPILED_FOLDERS and BUNDLES). */
export interface CompiledInventory {
  readonly packages: readonly CompiledPackage[];
  readonly bundles: readonly Bundle[];
}

const NOTHING_COMPILED: CompiledInventory = { packages: [], bundles: [] };

function compiledSection(compiled: CompiledInventory): string[] {
  const packageRows = [...compiled.packages]
    .sort(
      (a, b) => a.name.localeCompare(b.name, 'en') || a.location.localeCompare(b.location, 'en'),
    )
    .map(
      (pkg) =>
        `| ${pkg.name} | ${pkg.version ?? 'not recorded'} | ${pkg.license ?? 'not declared'} | ${pkg.location} |`,
    );
  const lines = [
    `## Compiled into installed packages (${String(compiled.packages.length)})`,
    '',
    '`pnpm licenses list` sees only installed packages. These are compiled into one of them; the license check reads their manifests from the installed package and fails on a declared license outside the policy (ADR-0047).',
    '',
    ...(packageRows.length === 0
      ? ['None.']
      : [
          '| Package | Version | License | Location |',
          '| --- | --- | --- | --- |',
          ...packageRows,
        ]),
    '',
  ];
  for (const bundle of compiled.bundles) {
    const rows = [...bundle.components]
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))
      .map(
        (component) =>
          `| ${component.name} | ${component.version ?? 'not recorded'} | ${component.license} | ${component.files.length === 0 ? '—' : component.files.join(', ')} |`,
      );
    lines.push(
      `## Bundled in ${bundle.package}/${bundle.folder} (${String(bundle.components.length)})`,
      '',
      `${bundle.purpose} The manifest of ${bundle.package} covers only the package itself; the check compares this list with the modules and files installed in this folder and fails when they differ.`,
      '',
      '| Component | Version | License | Files |',
      '| --- | --- | --- | --- |',
      ...rows,
      '',
    );
  }
  return lines;
}

/** Deterministic THIRD_PARTY_LICENSES.md content. */
export function renderInventory(
  production: readonly PackageLicense[],
  development: readonly PackageLicense[],
  exceptions: readonly LicenseException[] = LICENSE_EXCEPTIONS,
  compiled: CompiledInventory = NOTHING_COMPILED,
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
    `Policy (AGENTS.md §0.5): production dependencies — including everything bundled into the browser — use one of ${[...ALLOWED_LICENSES].sort().join(', ')}. The only exceptions are the reviewed ones listed below (ADR-0036, ADR-0047). Development-only tools are not shipped and are listed for completeness.`,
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
    ...compiledSection(compiled),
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
