import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@formtools/shared/i18n';
import {
  COMPANY_PAGES,
  localizePath,
  POLICY_PAGES,
  ROUTES,
  type LegalPage,
} from '@formtools/shared/routes';
import { SOCIAL_NETWORKS, type PublicSettings } from '@formtools/shared/schemas/settings';
import { Container } from '@formtools/ui/components/container';
import type { HubLink, ToolLink } from '@/lib/catalog';
import { LanguageSwitcher } from './language-switcher';

const LINK_CLASS =
  'inline-flex min-h-11 items-center text-sm text-fg-muted transition-colors hover:text-fg lg:min-h-9';

function FooterColumn({
  title,
  links,
}: {
  readonly title: string;
  readonly links: readonly { readonly href: string; readonly label: string }[];
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      <ul className="mt-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className={LINK_CLASS}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Footer (AGENTS.md §6): popular tools, categories and the guides, company and legal pages, language. */
export async function SiteFooter({
  locale,
  settings,
  hubs,
  popularTools,
}: {
  readonly locale: Locale;
  readonly settings: PublicSettings;
  readonly hubs: readonly HubLink[];
  readonly popularTools: readonly ToolLink[];
}) {
  const t = await getTranslations({ locale });
  const { siteName, tagline, footerText, socialLinks } = settings.branding;
  const pageLink = (page: LegalPage) => ({
    href: localizePath(locale, ROUTES.legal(page)),
    label: t(`pages.${page}`),
  });
  const social = SOCIAL_NETWORKS.flatMap((network) => {
    const href = socialLinks[network];
    return href === undefined ? [] : [{ network, href }];
  });

  return (
    <footer
      aria-label={t('footer.label')}
      className="mt-20 border-t border-border bg-surface-sunken"
    >
      <Container className="py-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div className="col-span-2 lg:col-span-1">
            <p className="font-semibold text-fg">{siteName}</p>
            {tagline === '' ? null : <p className="mt-1 text-sm text-fg-muted">{tagline}</p>}
            <p className="mt-4 max-w-sm text-sm text-fg-muted">
              {t('footer.independence', { siteName })}
            </p>
            {footerText === '' ? null : (
              <p className="mt-3 max-w-sm text-sm text-fg-muted">{footerText}</p>
            )}
          </div>
          <FooterColumn
            title={t('footer.popularTools')}
            links={popularTools.map((tool) => ({ href: tool.href, label: tool.name }))}
          />
          <FooterColumn
            title={t('footer.categories')}
            links={[
              ...hubs.map((hub) => ({ href: hub.href, label: hub.name })),
              { href: localizePath(locale, ROUTES.guides()), label: t('pages.guides') },
            ]}
          />
          <FooterColumn title={t('footer.company')} links={COMPANY_PAGES.map(pageLink)} />
          <FooterColumn title={t('footer.legal')} links={POLICY_PAGES.map(pageLink)} />
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border pt-6">
          <p className="mr-auto text-sm text-fg-muted">
            {t('footer.copyright', { year: new Date().getUTCFullYear(), siteName })}
          </p>
          {social.length === 0 ? null : (
            <div className="flex flex-wrap items-center gap-x-4">
              <span className="sr-only">{t('footer.follow')}:</span>
              {social.map(({ network, href }) => (
                <a key={network} href={href} rel="me noopener" className={LINK_CLASS}>
                  {t(`footer.social.${network}`)}
                </a>
              ))}
            </div>
          )}
          <LanguageSwitcher locale={locale} label={t('footer.language')} />
        </div>
      </Container>
    </footer>
  );
}
