import type { Metadata } from 'next';
import { LegalDocumentPage, legalMetadata } from '@/components/legal-document';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/disclaimer'>): Promise<Metadata> {
  return legalMetadata('disclaimer', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/disclaimer'>) {
  return <LegalDocumentPage id="disclaimer" locale={await resolveLocale(params)} />;
}
