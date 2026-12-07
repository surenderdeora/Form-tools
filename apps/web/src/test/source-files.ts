/** Reads the app's own source files for static checks (security rules, segment config). */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SRC_DIR = fileURLToPath(new URL('../', import.meta.url));

export interface SourceFile {
  /** Path relative to `src/`, with forward slashes (`components/json-ld.tsx`). */
  readonly path: string;
  readonly text: string;
}

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

/** Every `.ts`/`.tsx` file under `src/`, tests excluded. */
export function sourceFiles(): SourceFile[] {
  return walk(SRC_DIR)
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => ({
      path: relative(SRC_DIR, file).split(sep).join('/'),
      text: readFileSync(file, 'utf8'),
    }));
}
