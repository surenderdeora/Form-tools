import { defineConfig } from 'drizzle-kit';

/**
 * `pnpm db:generate` diffs src/schema against the committed snapshots and writes a new SQL
 * migration into ./drizzle. Production only ever applies committed migrations (never `push`).
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
});
