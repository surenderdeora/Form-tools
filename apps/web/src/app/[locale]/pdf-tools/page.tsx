import type { Metadata } from 'next';
import { HubPage, hubMetadata } from '@/components/hub-page';
import { resolveLocale } from '@/lib/page';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/pdf-tools'>): Promise<Metadata> {
  return hubMetadata('pdf-tools', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/pdf-tools'>) {
  return <HubPage hub="pdf-tools" locale={await resolveLocale(params)} />;
}
