/** Runs once when a server instance starts (Next.js instrumentation). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { validateServerEnv } = await import('./lib/server-env');
  validateServerEnv();
}
