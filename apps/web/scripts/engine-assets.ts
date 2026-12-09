/**
 * Runs before `next dev` and `next build`: copies the files the tool engine fetches (pdf.js
 * data and the text fonts) from the installed packages into `public/engine/` (ADR-0064). The
 * folder is rebuilt every time, so files of older package versions never linger.
 */
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_ASSETS_PATH, engineAssetCopies } from '../src/lib/engine-assets';

const require = createRequire(import.meta.url);
const publicDir = fileURLToPath(new URL('../public/', import.meta.url));

function packageDir(packageName: string): string {
  return dirname(require.resolve(`${packageName}/package.json`));
}

const copies = engineAssetCopies((packageName, folder) =>
  readdirSync(join(packageDir(packageName), folder)),
);
rmSync(join(publicDir, ENGINE_ASSETS_PATH), { recursive: true, force: true });
for (const copy of copies) {
  const target = join(publicDir, copy.target);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(packageDir(copy.packageName), copy.source), target);
}
process.stdout.write(
  `Engine assets: ${String(copies.length)} files in public${ENGINE_ASSETS_PATH}.\n`,
);
