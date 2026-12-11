import type { Metadata } from 'next';
import { LegalDocumentPage, legalMetadata } from '@/components/legal-document';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/cookies'>): Promise<Metadata> {
  return legalMetadata('cookies', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/cookies'>) {
  return <LegalDocumentPage id="cookies" locale={await resolveLocale(params)} />;
}
