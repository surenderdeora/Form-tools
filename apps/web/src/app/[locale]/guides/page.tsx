import type { Metadata } from 'next';
import { GuidesPage, guidesMetadata } from '@/components/guide-page';
import { resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/guides'>): Promise<Metadata> {
  return guidesMetadata(await resolveLocale(params));
}

export default async function Page({ params }: PageProps<'/[locale]/guides'>) {
  return <GuidesPage locale={await resolveLocale(params)} />;
}
