import type { Metadata } from 'next';
import { HubPage, hubMetadata } from '@/components/hub-page';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/image-tools'>): Promise<Metadata> {
  return hubMetadata('image-tools', await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/image-tools'>) {
  return <HubPage hub="image-tools" locale={await resolveLocale(params)} />;
}
