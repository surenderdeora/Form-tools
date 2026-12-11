import type { Metadata } from 'next';
import { isLocale } from '@formtools/shared/i18n';
import { GuidePage, guideMetadata } from '@/components/guide-page';
import { GUIDE_SLUGS } from '@/content/guides';
import { resolveLocale } from '@/lib/page';

/** Every guide is written in every locale; any other slug is the prerendered 404 (ADR-0042). */
export const dynamicParams = false;

export function generateStaticParams({
  params,
}: {
  readonly params: { readonly locale: string };
}): { slug: string }[] {
  return isLocale(params.locale) ? GUIDE_SLUGS.map((slug) => ({ slug })) : [];
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/guides/[slug]'>): Promise<Metadata> {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return guideMetadata(locale, slug);
}

export default async function Page({ params }: PageProps<'/[locale]/guides/[slug]'>) {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return <GuidePage locale={locale} slug={slug} />;
}
