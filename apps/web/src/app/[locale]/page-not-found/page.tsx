import type { Metadata } from 'next';
import { NotFoundView, notFoundMetadata } from '@/components/not-found-view';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata(): Promise<Metadata> {
  return notFoundMetadata();
}

/**
 * Target of the fallback rewrites in next.config.ts: every URL that no page matches gets this
 * prerendered page with status 404, so unknown URLs cost no rendering and keep working while
 * the API is down.
 */
export default function PageNotFound() {
  return <NotFoundView />;
}
