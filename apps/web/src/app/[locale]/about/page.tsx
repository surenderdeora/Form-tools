import type { Metadata } from 'next';
import { LegalDocumentPage, legalMetadata } from '@/components/legal-document';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/about'>): Promise<Metadata> {
  return legalMetadata('about', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/about'>) {
  return <LegalDocumentPage id="about" locale={await resolveLocale(params)} />;
}
