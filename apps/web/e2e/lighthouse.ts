/**
 * Lighthouse CI on the production build (AGENTS.md §15): Lighthouse's default mobile emulation and
 * simulated throttling, ads off and the API down, served the way the browser suites serve it
 * (ADR-0043). Budgets live in lighthouserc.json; each page runs five times and the median run is
 * asserted (ADR-0048). Chrome is Playwright's Chromium, so nothing else needs installing.
 * Run `pnpm build` first; reports land in `.lighthouseci/`.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { LOCALES } from '@formtools/shared/i18n';
import { absoluteUrl, localizePath, ROUTES, type AppPath } from '@formtools/shared/routes';
import { E2E_BASE_URL } from './support/constants';
import { E2E_HEALTH_URL, testServerEnv } from './support/server';

/** Pages measured in every locale. The key tool pages join them in P11. */
const PAGES: readonly AppPath[] = [ROUTES.home()];

const SERVER_START_TIMEOUT_MS = 120_000;

const appDir = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(server: ChildProcess): Promise<void> {
  const deadline = Date.now() + SERVER_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`The server exited with code ${String(server.exitCode)} before answering.`);
    }
    try {
      if ((await fetch(E2E_HEALTH_URL)).ok) return;
    } catch {
      // Not listening yet.
    }
    await delay(250);
  }
  throw new Error(`The server did not answer ${E2E_HEALTH_URL} within the start timeout.`);
}

/** Stops the server and the Next.js process it started (Windows does not end children). */
function stopServer(server: ChildProcess): void {
  if (server.pid === undefined || server.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    // serve-build.ts forwards the signal to the server and exits with it.
    server.kill('SIGTERM');
  }
}

function runLighthouseCi(urls: readonly string[]): Promise<number> {
  const args = [
    require.resolve('@lhci/cli/src/cli.js'),
    'autorun',
    '--config=lighthouserc.json',
    `--collect.chromePath=${chromium.executablePath()}`,
    ...urls.map((url) => `--collect.url=${url}`),
  ];
  // Ubuntu runners do not allow Chromium's user-namespace sandbox; Playwright disables it too.
  if (process.platform === 'linux') args.push('--collect.settings.chromeFlags=--no-sandbox');
  const lhci = spawn(process.execPath, args, { cwd: appDir, stdio: 'inherit', env: process.env });
  return new Promise((resolve, reject) => {
    lhci.on('error', reject);
    lhci.on('exit', (code) => {
      resolve(code ?? 1);
    });
  });
}

async function main(): Promise<number> {
  const urls = PAGES.flatMap((path) =>
    LOCALES.map((locale) => absoluteUrl(E2E_BASE_URL, localizePath(locale, path))),
  );
  const server = spawn(process.execPath, ['e2e/serve-build.ts'], {
    cwd: appDir,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ...testServerEnv() },
  });
  try {
    await waitForServer(server);
    // The first request for a route loads its server code; a cold server answered /hi in about
    // 400 ms instead of 10 ms and skewed that run. Production is warmed after every deploy too.
    for (const url of urls) await (await fetch(url)).text();
    return await runLighthouseCi(urls);
  } finally {
    stopServer(server);
  }
}

process.exitCode = await main();
