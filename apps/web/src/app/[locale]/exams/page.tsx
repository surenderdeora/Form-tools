import type { Metadata } from 'next';
import { HubPage, hubMetadata } from '@/components/hub-page';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/exams'>): Promise<Metadata> {
  return hubMetadata('exams', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/exams'>) {
  return <HubPage hub="exams" locale={await resolveLocale(params)} />;
}
