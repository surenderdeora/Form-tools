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
  return isLocale(params.locale) ? presetPageParams('passport-visa-photo') : [];
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/passport-visa-photo/[slug]'>): Promise<Metadata> {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return presetPageMetadata('passport-visa-photo', locale, slug);
}

export default async function Page({ params }: PageProps<'/[locale]/passport-visa-photo/[slug]'>) {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return <PresetPage hub="passport-visa-photo" locale={locale} slug={slug} />;
}
