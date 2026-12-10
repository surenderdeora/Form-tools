/**
 * Serves the production build for browser tests and Lighthouse the way the container does:
 * the standalone server with the static files copied next to it. The environment comes from
 * the caller (playwright.config.ts, e2e/lighthouse.ts). Run `pnpm build` first.
 *
 * With a name (`node e2e/serve-build.ts web-data`), it serves a fresh copy of the app under that
 * name beside the original (ADR-0071): Next.js writes regenerated pages into the folder it runs
 * from, so a second server needs its own. Links in the build (pnpm's packages) are recreated as
 * directory junctions, which Windows allows without extra rights.
 */
import { spawn } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const appsDir = join(appDir, '.next', 'standalone', 'apps');
const buildDir = join(appsDir, 'web');
const copyName = process.argv[2];

if (!existsSync(join(buildDir, 'server.js'))) {
  process.stderr.write(
    'No production build found. Run `pnpm build` (or `pnpm test:e2e` from the root).\n',
  );
  process.exit(1);
}
if (copyName !== undefined && !/^web-[a-z]+$/u.test(copyName)) {
  process.stderr.write(`Copy names look like web-data, not ${copyName}.\n`);
  process.exit(1);
}

/** Copies `from` to `to`, leaving out `skip`; links become junctions (or copied files). */
function copyTree(from: string, to: string, skip: ReadonlySet<string>): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const source = join(from, name);
    const target = join(to, name);
    if (skip.has(source)) continue;
    const entry = lstatSync(source);
    if (entry.isSymbolicLink()) {
      const real = realpathSync(source);
      if (statSync(real).isDirectory()) symlinkSync(real, target, 'junction');
      else copyFileSync(real, target);
    } else if (entry.isDirectory()) {
      copyTree(source, target, skip);
    } else {
      copyFileSync(source, target);
    }
  }
}

const staticSource = join(appDir, '.next', 'static');
const publicSource = join(appDir, 'public');
const serveDir = copyName === undefined ? buildDir : join(appsDir, copyName);
if (copyName !== undefined) {
  rmSync(serveDir, { recursive: true, force: true });
  // The first server copies its static files into the build folder meanwhile; take them from
  // the app instead.
  copyTree(
    buildDir,
    serveDir,
    new Set([join(buildDir, '.next', 'static'), join(buildDir, 'public')]),
  );
}

const staticTarget = join(serveDir, '.next', 'static');
rmSync(staticTarget, { recursive: true, force: true });
cpSync(staticSource, staticTarget, { recursive: true });
if (existsSync(publicSource)) cpSync(publicSource, join(serveDir, 'public'), { recursive: true });

const server = spawn(process.execPath, [join(serveDir, 'server.js')], {
  stdio: 'inherit',
  env: process.env,
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => {
  process.exit(code ?? 0);
});
