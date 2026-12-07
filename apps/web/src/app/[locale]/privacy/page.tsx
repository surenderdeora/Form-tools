import type { Metadata } from 'next';
import { LegalDocumentPage, legalMetadata } from '@/components/legal-document';
import { resolveLocale } from '@/lib/page';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/privacy'>): Promise<Metadata> {
  return legalMetadata('privacy', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/privacy'>) {
  return <LegalDocumentPage id="privacy" locale={await resolveLocale(params)} />;
}
