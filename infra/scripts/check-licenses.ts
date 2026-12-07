/**
 * `pnpm licenses:policy` fails on a license policy violation (CI on every pull request).
 * `pnpm licenses:check`  also fails when THIRD_PARTY_LICENSES.md is out of date (release check).
 * `pnpm licenses:write`  enforces the policy and regenerates THIRD_PARTY_LICENSES.md (CI does
 *                        this on main after merges, so dependency-update PRs never get stuck).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  comparableInventory,
  findViolations,
  flattenReport,
  licenseReportSchema,
  renderInventory,
  type PackageLicense,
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

function listLicenses(scope: '--prod' | '--dev'): PackageLicense[] {
  const output = runPnpm(['-r', 'licenses', 'list', '--json', scope]);
  return flattenReport(licenseReportSchema.parse(JSON.parse(output)), isPlatformSpecific);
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
  const production = listLicenses('--prod');
  const development = listLicenses('--dev');
  const violations = findViolations(production);
  if (violations.length > 0) {
    process.stderr.write('Production dependencies outside the license policy:\n');
    for (const pkg of violations) {
      process.stderr.write(`  - ${pkg.name}@${pkg.versions.join(', ')}: ${pkg.license}\n`);
    }
    process.exit(1);
  }
  if (mode === '--policy') {
    process.stdout.write(`License policy OK (${String(production.length)} production packages).\n`);
    return;
  }
  const inventory = renderInventory(production, development);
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
