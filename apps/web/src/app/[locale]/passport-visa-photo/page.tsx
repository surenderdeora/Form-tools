import type { Metadata } from 'next';
import { HubPage, hubMetadata } from '@/components/hub-page';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/passport-visa-photo'>): Promise<Metadata> {
  return hubMetadata('passport-visa-photo', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/passport-visa-photo'>) {
  return <HubPage hub="passport-visa-photo" locale={await resolveLocale(params)} />;
}
