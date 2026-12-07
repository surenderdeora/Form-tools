import type { Metadata } from 'next';
import { NotFoundContent, notFoundMetadata } from '@/components/not-found-view';

export async function generateMetadata(): Promise<Metadata> {
  return notFoundMetadata();
}

/** Boundary UI for notFound() calls (in the browser, and for any page that throws one). */
export default function NotFound() {
  return <NotFoundContent />;
}
