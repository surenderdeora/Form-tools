import type { Metadata } from 'next';
import { LegalDocumentPage, legalMetadata } from '@/components/legal-document';
import { resolveLocale } from '@/lib/page';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/terms'>): Promise<Metadata> {
  return legalMetadata('terms', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/terms'>) {
  return <LegalDocumentPage id="terms" locale={await resolveLocale(params)} />;
}
