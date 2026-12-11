import { Gift, ShieldCheck, Smartphone } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, presetPath, ROUTES } from '@formtools/shared/routes';
import { pickLocalized } from '@formtools/shared/schemas/common';
import { Container } from '@formtools/ui/components/container';
import { JsonLd } from '@/components/json-ld';
import { CardGrid, ChipList, FaqList, Section } from '@/components/page-parts';
import { SearchButton } from '@/components/search-button';
import {
  hubLinks,
  popularPresetPages,
  presetLinks,
  rankTools,
  toolLinks,
  type ToolLink,
} from '@/lib/catalog';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext, resolveLocale } from '@/lib/page';
import { publishedPresetsOf } from '@/lib/presets';
import { faqNode, jsonLdGraph, organizationNode, websiteNode } from '@/lib/structured-data';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

const FAQ_KEYS = ['upload', 'rejected', 'units', 'kb', 'free'] as const;
const TRUST_ITEMS = [
  { key: 'private', icon: ShieldCheck },
  { key: 'free', icon: Gift },
  { key: 'mobile', icon: Smartphone },
] as const;
const TOP_TOOL_COUNT = 8;
const SIZE_CHIP_COUNT = 8;
const EXAM_CHIP_COUNT = 10;
/** Shown in "Popular for exams" until exam pages with verified requirements are published. */
const EXAM_TOOL_SLUGS: readonly string[] = [
  'photo-resizer',
  'signature-resizer',
  'resize-image-to-kb',
  'add-name-date-on-photo',
  'age-calculator',
];

export async function generateMetadata({ params }: PageProps<'/[locale]'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  return pageMetadata({
    locale,
    path: ROUTES.home(),
    title: t('home.metaTitle'),
    description: t('home.metaDescription'),
    siteUrl,
    settings,
  });
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const locale = await resolveLocale(params);
  const [{ settings, siteUrl, visibility }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  const ranked = rankTools(visibility);
  const [hubs, topTools, examTools, sizes, examPresets] = await Promise.all([
    hubLinks(locale, visibility),
    toolLinks(locale, ranked.slice(0, TOP_TOOL_COUNT)),
    toolLinks(
      locale,
      ranked.filter((tool) => EXAM_TOOL_SLUGS.includes(tool.slug)),
    ),
    presetLinks(locale, popularPresetPages(['image-kb', 'pdf-kb']).slice(0, SIZE_CHIP_COUNT)),
    publishedPresetsOf(['exam']),
  ]);
  const faqs = FAQ_KEYS.map((key) => ({
    question: t(`home.faq.${key}.question`),
    answer: t(`home.faq.${key}.answer`),
  }));
  const examChips =
    examPresets.length > 0
      ? examPresets.slice(0, EXAM_CHIP_COUNT).map((preset) => ({
          key: preset.slug,
          href: localizePath(locale, presetPath(preset.kind, preset.slug)),
          label: pickLocalized(preset.name, locale),
        }))
      : examTools.map((tool: ToolLink) => ({ key: tool.slug, href: tool.href, label: tool.name }));

  return (
    <div {...pageTypeAttribute('home')}>
      <JsonLd
        data={jsonLdGraph([
          organizationNode(siteUrl, settings),
          websiteNode(siteUrl, settings, locale),
          faqNode(faqs),
        ])}
      />
      <div className="border-b border-border bg-surface-sunken">
        <Container className="py-12 sm:py-16">
          <h1 className="max-w-3xl text-[2rem] leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            {t('home.title')}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-pretty text-fg-muted">{t('home.lead')}</p>
          <div className="mt-8">
            <SearchButton
              href={localizePath(locale, ROUTES.search())}
              label={t('home.searchCta')}
              variant="hero"
            />
          </div>
          <div className="mt-8">
            <h2 className="text-sm font-medium text-fg-muted">{t('home.popularSizes')}</h2>
            <div className="mt-3">
              <ChipList
                items={sizes.map((size) => ({
                  key: size.slug,
                  href: size.href,
                  label: size.title,
                }))}
              />
            </div>
          </div>
        </Container>
      </div>
      <Container>
        <Section id="exams" title={t('home.examsTitle')}>
          <ChipList items={examChips} />
        </Section>
        <Section id="top-tools" title={t('home.topToolsTitle')}>
          <CardGrid
            columns={4}
            items={topTools.map((tool) => ({
              key: tool.slug,
              href: tool.href,
              title: tool.name,
              description: tool.summary,
              icon: { tool: tool.icon },
            }))}
          />
        </Section>
        <Section id="categories" title={t('home.categoriesTitle')}>
          <CardGrid
            items={hubs.map((hub) => ({
              key: hub.hub,
              href: hub.href,
              title: hub.name,
              description: hub.summary,
              icon: { hub: hub.hub },
              meta: t('common.toolCount', { count: hub.tools.length }),
            }))}
          />
        </Section>
        <Section id="trust" title={t('home.trustTitle')}>
          <ul className="grid gap-6 sm:grid-cols-3">
            {TRUST_ITEMS.map(({ key, icon: Icon }) => (
              <li key={key} className="flex gap-3">
                <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-accent-text" />
                <div>
                  <h3 className="font-medium">{t(`home.trust.${key}Title`)}</h3>
                  <p className="mt-1 text-sm text-fg-muted">{t(`home.trust.${key}Body`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
        <Section id="faq" title={t('home.faqTitle')}>
          <FaqList faqs={faqs} />
        </Section>
      </Container>
    </div>
  );
}
