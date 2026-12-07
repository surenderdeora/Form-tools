/**
 * Runs after `next build`: adds V8's compile hint to the framework chunks that every page loads
 * (ADR-0049). Idempotent, so a repeated run leaves the build unchanged.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rootMainFiles, withCompileHint } from '../src/lib/compile-hints';

const nextDir = fileURLToPath(new URL('../.next/', import.meta.url));
const manifest: unknown = JSON.parse(readFileSync(join(nextDir, 'build-manifest.json'), 'utf8'));
const files = rootMainFiles(manifest);
for (const file of files) {
  const path = join(nextDir, file);
  writeFileSync(path, withCompileHint(readFileSync(path, 'utf8')));
}
process.stdout.write(`Compile hints on ${String(files.length)} framework chunks (ADR-0049).\n`);
