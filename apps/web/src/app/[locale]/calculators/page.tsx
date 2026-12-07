import type { Metadata } from 'next';
import { HubPage, hubMetadata } from '@/components/hub-page';
import { resolveLocale } from '@/lib/page';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/calculators'>): Promise<Metadata> {
  return hubMetadata('calculators', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/calculators'>) {
  return <HubPage hub="calculators" locale={await resolveLocale(params)} />;
}
