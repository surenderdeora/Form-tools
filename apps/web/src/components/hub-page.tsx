/**
 * Hub pages (AGENTS.md §5): one per category or audience, generated from the tool registry and
 * the published presets. Each hub has its own introduction, so no two hubs are alike.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@formtools/shared/i18n';
import { absoluteUrl, localizePath, ROUTES, type Hub } from '@formtools/shared/routes';
import { pickLocalized } from '@formtools/shared/schemas/common';
import type { PresetKind } from '@formtools/shared/schemas/presets';
import type { SizePresetPage } from '@formtools/shared/tools';
import { Container } from '@formtools/ui/components/container';
import { hubLinks, popularPresetPages, presetLinks, visibleHubs } from '@/lib/catalog';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import { publishedPresetsOf } from '@/lib/presets';
import { breadcrumbNode, jsonLdGraph } from '@/lib/structured-data';
import { JsonLd } from './json-ld';
import { Breadcrumbs, CardGrid, ChipList, PageHeader, Section } from './page-parts';

/** Ready-made size pages listed on each hub. */
const HUB_SIZE_KINDS: Readonly<Record<Hub, readonly SizePresetPage['kind'][]>> = {
  'image-tools': ['image-kb', 'image-pixels'],
  'pdf-tools': ['pdf-kb'],
  calculators: [],
  exams: ['image-kb', 'image-pixels'],
  'passport-visa-photo': [],
};

/** Published presets (with their own pages) listed on each hub. */
const HUB_PRESET_KINDS: Readonly<Record<Hub, readonly PresetKind[]>> = {
  'image-tools': [],
  'pdf-tools': [],
  calculators: [],
  exams: ['exam'],
  'passport-visa-photo': ['passport', 'visa'],
};

export async function hubMetadata(hub: Hub, locale: Locale): Promise<Metadata> {
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  return pageMetadata({
    locale,
    path: ROUTES.hub(hub),
    title: t(`hubs.${hub}.metaTitle`),
    description: t(`hubs.${hub}.metaDescription`),
    siteUrl,
    settings,
  });
}

export async function HubPage({ hub, locale }: { readonly hub: Hub; readonly locale: Locale }) {
  const [{ siteUrl, visibility }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  if (!visibleHubs(visibility).includes(hub)) notFound();
  const [hubs, sizes, presets] = await Promise.all([
    hubLinks(locale, visibility),
    presetLinks(locale, popularPresetPages(HUB_SIZE_KINDS[hub])),
    HUB_PRESET_KINDS[hub].length === 0
      ? Promise.resolve([])
      : publishedPresetsOf(HUB_PRESET_KINDS[hub]),
  ]);
  const current = hubs.find((link) => link.hub === hub);
  if (current === undefined) notFound();
  const crumbs = [
    { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
    { name: current.name, href: current.href },
  ];
  const presetsTitle =
    hub === 'exams' ? t('hubs.exams.presetsTitle') : t('hubs.passport-visa-photo.title');

  return (
    <Container>
      <JsonLd
        data={jsonLdGraph([
          breadcrumbNode(
            crumbs.map((crumb) => ({
              name: crumb.name,
              url: absoluteUrl(
                siteUrl,
                crumb.href.startsWith('/') ? (crumb.href as `/${string}`) : '/',
              ),
            })),
          ),
        ])}
      />
      <Breadcrumbs label={t('common.breadcrumb')} items={crumbs} />
      <PageHeader title={t(`hubs.${hub}.title`)} lead={t(`hubs.${hub}.lead`)} />
      <Section id="tools" title={t('hub.toolsTitle')} className="mt-8">
        <CardGrid
          items={current.tools.map((tool) => ({
            key: tool.slug,
            href: tool.href,
            title: tool.name,
            description: tool.summary,
            icon: { tool: tool.icon },
          }))}
        />
      </Section>
      {HUB_PRESET_KINDS[hub].length === 0 ? null : (
        <Section id="presets" title={presetsTitle}>
          {presets.length === 0 ? (
            <p className="max-w-2xl text-fg-muted">
              {hub === 'exams'
                ? t('hubs.exams.noPresets')
                : t('hubs.passport-visa-photo.noPresets')}
            </p>
          ) : (
            <ChipList
              items={presets.map((preset) => ({
                key: preset.slug,
                href: localizePath(locale, ROUTES.exam(preset.slug)),
                label: pickLocalized(preset.name, locale),
              }))}
            />
          )}
        </Section>
      )}
      {sizes.length === 0 ? null : (
        <Section id="sizes" title={t('hub.sizesTitle')}>
          <ChipList
            items={sizes.map((size) => ({ key: size.slug, href: size.href, label: size.title }))}
          />
        </Section>
      )}
      <div className="prose-content mt-14 text-fg-muted">
        <p>{t(`hubs.${hub}.intro`)}</p>
      </div>
      <Section id="other-hubs" title={t('hub.otherHubs')}>
        <CardGrid
          items={hubs
            .filter((link) => link.hub !== hub)
            .map((link) => ({
              key: link.hub,
              href: link.href,
              title: link.name,
              description: link.summary,
              icon: { hub: link.hub },
              meta: t('common.toolCount', { count: link.tools.length }),
            }))}
        />
      </Section>
    </Container>
  );
}
