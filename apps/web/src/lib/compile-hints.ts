/**
 * V8 explicit compile hints for the framework chunks every page loads (ADR-0049). With the magic
 * comment as its first line, Chrome 136+ compiles every function of the file eagerly on a
 * background thread while the script streams in. Without it, V8 compiles each module factory
 * on the main thread when the runtime first calls it, which made the boot of React DOM and the
 * router one long task. Other browsers read the line as an ordinary comment.
 */
import { z } from 'zod';

export const COMPILE_HINT = '//# allFunctionsCalledOnLoad';

/** Next.js lists the chunks that every page loads as `rootMainFiles` in its build manifest. */
const buildManifestSchema = z.object({
  rootMainFiles: z.array(z.string().regex(/^static\/chunks\/[\w.-]+\.js$/u)).min(1),
});

/** Paths of the framework chunks, relative to the `.next` folder. */
export function rootMainFiles(manifest: unknown): string[] {
  const parsed = buildManifestSchema.safeParse(manifest);
  if (!parsed.success) {
    throw new Error(
      `The Next.js build manifest has no usable rootMainFiles list; review ADR-0049 (${parsed.error.message})`,
    );
  }
  return parsed.data.rootMainFiles;
}

/** The chunk with the hint as its first line; a chunk that has it already stays the same. */
export function withCompileHint(source: string): string {
  return source.startsWith(`${COMPILE_HINT}\n`) ? source : `${COMPILE_HINT}\n${source}`;
}
