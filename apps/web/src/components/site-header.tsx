import { getTranslations } from 'next-intl/server';
import type { Locale } from '@formtools/shared/i18n';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import { Container } from '@formtools/ui/components/container';
import { CATEGORY_HUBS, type HubLink } from '@/lib/catalog';
import { logoFor } from '@/lib/site';
import { BrandLink } from './brand-link';
import { HubMenu, type HubMenuItem } from './hub-menu';
import { LanguageSwitcher } from './language-switcher';
import { MobileNav } from './mobile-nav';
import { MobileNavContent, ToolsMegaPanel } from './nav-panels';
import { SearchButton } from './search-button';
import { ThemeToggle } from './theme-toggle';

/**
 * Slim sticky header (AGENTS.md §6): brand, mega-menu on desktop, search, language and theme.
 * Phones get a search icon and a menu button that opens a bottom sheet.
 */
export async function SiteHeader({
  locale,
  settings,
  hubs,
}: {
  readonly locale: Locale;
  readonly settings: PublicSettings;
  /** Visible hubs with their tools (from the registry). */
  readonly hubs: readonly HubLink[];
}) {
  const t = await getTranslations({ locale });
  const siteName = settings.branding.siteName;
  const categories = hubs.filter((hub) => CATEGORY_HUBS.includes(hub.hub));
  const menuItems: HubMenuItem[] = [
    { id: 'tools', label: t('nav.tools'), panel: <ToolsMegaPanel hubs={categories} /> },
    ...hubs
      .filter((hub) => !CATEGORY_HUBS.includes(hub.hub))
      .map((hub) => ({ id: hub.hub, label: hub.name, href: hub.href })),
  ];
  const themeLabels = {
    label: t('theme.label'),
    system: t('theme.system'),
    light: t('theme.light'),
    dark: t('theme.dark'),
  };
  const languageLabel = t('language.label');

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <Container className="flex h-16 items-center gap-2">
        <BrandLink
          href={localizePath(locale, ROUTES.home())}
          siteName={siteName}
          label={t('header.homeLink', { siteName })}
          logoLight={logoFor(settings, 'light')}
          logoDark={settings.branding.logoDark}
        />
        <nav aria-label={t('header.primaryNav')} className="ml-4 hidden lg:block">
          <HubMenu items={menuItems} />
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <SearchButton
            href={localizePath(locale, ROUTES.search())}
            label={t('palette.trigger')}
            variant="header"
          />
          <div className="hidden items-center gap-1 sm:flex">
            <LanguageSwitcher locale={locale} label={languageLabel} />
            <ThemeToggle labels={themeLabels} />
          </div>
          <MobileNav
            openLabel={t('common.openMenu')}
            title={t('common.menuTitle')}
            closeLabel={t('common.close')}
          >
            <MobileNavContent
              label={t('header.primaryNav')}
              hubs={hubs}
              settings={
                <>
                  <LanguageSwitcher locale={locale} label={languageLabel} />
                  <ThemeToggle labels={themeLabels} />
                </>
              }
            />
          </MobileNav>
        </div>
      </Container>
    </header>
  );
}
