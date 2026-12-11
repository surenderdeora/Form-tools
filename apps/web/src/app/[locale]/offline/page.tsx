import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import { buttonClassName } from '@formtools/ui/components/button';
import { Container } from '@formtools/ui/components/container';
import { PageHeader } from '@/components/page-parts';
import { ReloadButton } from '@/components/reload-button';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext, resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/offline'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  return pageMetadata({
    locale,
    path: ROUTES.offline(),
    title: t('offline.metaTitle'),
    description: t('offline.metaDescription'),
    siteUrl,
    settings,
    indexable: false,
  });
}

/** Served by the service worker when a page is opened without a connection (noindex). */
export default async function OfflinePage({ params }: PageProps<'/[locale]/offline'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale });
  return (
    <Container {...pageTypeAttribute('offline')} className="pb-16">
      <PageHeader title={t('offline.title')} lead={t('offline.body')}>
        <div className="mt-6 flex flex-wrap gap-3">
          <ReloadButton label={t('offline.retry')} />
          <Link
            href={localizePath(locale, ROUTES.home())}
            className={buttonClassName({ variant: 'secondary' })}
          >
            {t('notFound.homeLink')}
          </Link>
        </div>
      </PageHeader>
    </Container>
  );
}
