/**
 * Bundles the API into one ESM file (ADR-0006). Native add-ons stay external and are installed
 * in the Docker image; CommonJS dependencies get a real `require` through createRequire.
 */
import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  target: 'node26',
  format: 'esm',
  sourcemap: 'linked',
  legalComments: 'linked',
  // pg-native is an optional accelerator that pg only loads when explicitly requested.
  external: ['pg-native'],
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  logLevel: 'warning',
});
