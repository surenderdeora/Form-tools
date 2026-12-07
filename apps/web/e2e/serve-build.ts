/**
 * Serves the production build for browser tests and Lighthouse the way the container does:
 * the standalone server with the static files copied next to it. The environment comes from
 * the caller (playwright.config.ts, e2e/lighthouse.ts). Run `pnpm build` first.
 */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const standaloneDir = join(appDir, '.next', 'standalone', 'apps', 'web');
const serverFile = join(standaloneDir, 'server.js');

if (!existsSync(serverFile)) {
  process.stderr.write(
    'No production build found. Run `pnpm build` (or `pnpm test:e2e` from the root).\n',
  );
  process.exit(1);
}

const staticTarget = join(standaloneDir, '.next', 'static');
rmSync(staticTarget, { recursive: true, force: true });
cpSync(join(appDir, '.next', 'static'), staticTarget, { recursive: true });
const publicDir = join(appDir, 'public');
if (existsSync(publicDir)) cpSync(publicDir, join(standaloneDir, 'public'), { recursive: true });

const server = spawn(process.execPath, [serverFile], { stdio: 'inherit', env: process.env });
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => {
  process.exit(code ?? 0);
});
