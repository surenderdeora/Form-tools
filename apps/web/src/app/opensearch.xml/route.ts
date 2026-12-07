import { getTranslations } from 'next-intl/server';
import { DEFAULT_LOCALE } from '@formtools/shared/i18n';
import { getPageContext } from '@/lib/page';
import { faviconUrl } from '@/lib/site';
import { buildOpenSearchXml, openSearchResponse } from '@/lib/site-files';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** Site search for the browser's address bar, linked from every page's head. */
export async function GET(): Promise<Response> {
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale: DEFAULT_LOCALE }),
  ]);
  return openSearchResponse(
    buildOpenSearchXml({
      siteUrl,
      siteName: settings.branding.siteName,
      description: t('meta.defaultDescription'),
      iconUrl: faviconUrl(siteUrl, settings),
    }),
  );
}
