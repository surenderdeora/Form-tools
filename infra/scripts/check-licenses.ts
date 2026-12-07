/**
 * `pnpm licenses:policy` fails on a license policy violation (CI on every pull request).
 * `pnpm licenses:check`  also fails when THIRD_PARTY_LICENSES.md is out of date (release check).
 * `pnpm licenses:write`  enforces the policy and regenerates THIRD_PARTY_LICENSES.md (CI does
 *                        this on main after merges, so dependency-update PRs never get stuck).
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUNDLES,
  bundleDrift,
  COMPILED_FOLDERS,
  comparableInventory,
  compiledPackageFrom,
  findCompiledViolations,
  findViolations,
  flattenReport,
  installPaths,
  licenseReportSchema,
  modulesMarkedIn,
  renderInventory,
  type Bundle,
  type BundleContents,
  type CompiledPackage,
  type LicenseReport,
} from './lib/licenses';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const inventoryPath = join(repoRoot, 'THIRD_PARTY_LICENSES.md');

/** Runs the same pnpm that launched this script (pnpm sets npm_execpath for scripts). */
function runPnpm(args: readonly string[]): string {
  const options = { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 } as const;
  const execPath = process.env.npm_execpath;
  if (execPath !== undefined && /\.[cm]?js$/.test(execPath)) {
    return execFileSync(process.execPath, [execPath, ...args], options);
  }
  if (execPath !== undefined && execPath !== '') return execFileSync(execPath, args, options);
  return execFileSync('pnpm', args, { ...options, shell: process.platform === 'win32' });
}

/** A package that declares `os`, `cpu` or `libc` is a per-platform native binary. */
function isPlatformSpecific(paths: readonly string[]): boolean {
  const [first] = paths;
  if (first === undefined) return false;
  try {
    const manifest: unknown = JSON.parse(readFileSync(join(first, 'package.json'), 'utf8'));
    return (
      typeof manifest === 'object' &&
      manifest !== null &&
      ('os' in manifest || 'cpu' in manifest || 'libc' in manifest)
    );
  } catch {
    return false;
  }
}

function licenseReport(scope: '--prod' | '--dev'): LicenseReport {
  const output = runPnpm(['-r', 'licenses', 'list', '--json', scope]);
  return licenseReportSchema.parse(JSON.parse(output));
}

/** Files under a folder, as paths relative to it with `/` separators. */
function filesUnder(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/** Every manifest in a compiled folder (nested node_modules excluded). */
function readCompiled(report: LicenseReport): CompiledPackage[] {
  return COMPILED_FOLDERS.flatMap(({ package: name, folder }) =>
    installPaths(report, name).flatMap((installPath) =>
      filesUnder(join(installPath, folder))
        .filter((file) => basename(file) === 'package.json' && !file.includes('node_modules/'))
        .map((file) => {
          const manifest: unknown = JSON.parse(
            readFileSync(join(installPath, folder, file), 'utf8'),
          );
          const location = [name, folder, dirname(file)].filter((part) => part !== '.').join('/');
          return compiledPackageFrom(manifest, location);
        })
        .filter((pkg) => pkg !== null),
    ),
  );
}

const SCRIPT = /\.[cm]?js$/u;
/** Type declarations, manifests and license texts are not components. */
const NOT_A_COMPONENT = /(\.d\.ts|\.json|(^|\/)LICENSE[^/]*)$/u;

function readBundle(installPath: string, bundle: Bundle): BundleContents {
  const folder = join(installPath, bundle.folder);
  const files = filesUnder(folder);
  return {
    modules: [
      ...new Set(
        files
          .filter((file) => SCRIPT.test(file))
          .flatMap((file) => modulesMarkedIn(readFileSync(join(folder, file), 'utf8'))),
      ),
    ].sort(),
    files: files.filter((file) => !SCRIPT.test(file) && !NOT_A_COMPONENT.test(file)),
  };
}

/** Differences between each reviewed bundle and the installed one. */
function bundleProblems(report: LicenseReport): string[] {
  return BUNDLES.flatMap((bundle) => {
    const paths = installPaths(report, bundle.package);
    if (paths.length === 0) return [`${bundle.package} is not installed; review BUNDLES`];
    return paths.flatMap((installPath) => bundleDrift(bundle, readBundle(installPath, bundle)));
  });
}

/** The committed inventory with normalized line endings ('' when it does not exist yet). */
function readInventory(): string {
  try {
    return readFileSync(inventoryPath, 'utf8').replaceAll('\r\n', '\n');
  } catch {
    return '';
  }
}

function main(mode: string | undefined): void {
  if (mode !== '--policy' && mode !== '--check' && mode !== '--write') {
    process.stderr.write('Usage: check-licenses.ts --policy | --check | --write\n');
    process.exit(1);
  }
  const productionReport = licenseReport('--prod');
  const production = flattenReport(productionReport, isPlatformSpecific);
  const development = flattenReport(licenseReport('--dev'), isPlatformSpecific);
  const compiled = readCompiled(productionReport);
  const problems = [
    ...findViolations(production).map(
      (pkg) => `${pkg.name}@${pkg.versions.join(', ')}: ${pkg.license}`,
    ),
    ...findCompiledViolations(compiled),
    ...bundleProblems(productionReport),
  ];
  if (problems.length > 0) {
    process.stderr.write(
      'Outside the license policy, or compiled code that changed since its review (ADR-0036, ADR-0047):\n',
    );
    for (const problem of problems) process.stderr.write(`  - ${problem}\n`);
    process.exit(1);
  }
  if (mode === '--policy') {
    process.stdout.write(`License policy OK (${String(production.length)} production packages).\n`);
    return;
  }
  const inventory = renderInventory(production, development, undefined, {
    packages: compiled,
    bundles: BUNDLES,
  });
  if (mode === '--write') {
    writeFileSync(inventoryPath, inventory);
    process.stdout.write(
      `Wrote ${inventoryPath} (${String(production.length)} production packages).\n`,
    );
    return;
  }
  if (comparableInventory(readInventory()) !== comparableInventory(inventory)) {
    process.stderr.write('THIRD_PARTY_LICENSES.md is out of date. Run: pnpm licenses:write\n');
    process.exit(1);
  }
  process.stdout.write(
    `License policy OK and THIRD_PARTY_LICENSES.md is current (${String(production.length)} production packages).\n`,
  );
}

main(process.argv[2]);
