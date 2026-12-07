import { getTranslations } from 'next-intl/server';
import { DEFAULT_LOCALE } from '@formtools/shared/i18n';
import { brandCardImage } from '@/lib/brand-images';
import { getPageContext } from '@/lib/page';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** Default share image, drawn from Settings until the owner uploads one (ADR-0047). */
export async function GET(): Promise<Response> {
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale: DEFAULT_LOCALE }),
  ]);
  const { branding } = settings;
  return brandCardImage({
    siteName: branding.siteName,
    tagline: branding.tagline,
    fallbackDescription: t('meta.defaultDescription'),
    siteUrl,
    brandColor: branding.brandColor,
  });
}
