import type { Metadata } from 'next';
import { isLocale } from '@formtools/shared/i18n';
import { PresetPage, presetPageMetadata, presetPageParams } from '@/components/preset-page';
import { resolveLocale } from '@/lib/page';

/**
 * Presets published after the build render on their first visit and are then cached like every
 * page; the proxy lets no other slug through (ADR-0071).
 */
export const dynamicParams = true;

export async function generateStaticParams({
  params,
}: {
  readonly params: { readonly locale: string };
}): Promise<{ slug: string }[]> {
  return isLocale(params.locale) ? presetPageParams('exams') : [];
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/exams/[slug]'>): Promise<Metadata> {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return presetPageMetadata('exams', locale, slug);
}

export default async function Page({ params }: PageProps<'/[locale]/exams/[slug]'>) {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return <PresetPage hub="exams" locale={locale} slug={slug} />;
}
