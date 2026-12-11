/**
 * Tool and size preset pages (AGENTS.md §5, §8; ADR-0064). Everything people read is server
 * HTML in this order: the H1, a one-sentence answer, the tool (above the fold on phones), how to
 * use it, what the page sets (size presets), why uploads fail, questions, related tools, ready-
 * made sizes, the guides that explain the tool, then when the page was last reviewed and its
 * sources. The workspace hydrates on top; without JavaScript the copy stays readable and a note
 * explains the tool needs it.
 */
import type { Metadata } from 'next';
import { getMessages, getTranslations } from 'next-intl/server';
import { LOCALE_META, type Locale } from '@formtools/shared/i18n';
import { formatNumber } from '@formtools/shared/i18n/format';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { absoluteUrl, localizePath, ROUTES } from '@formtools/shared/routes';
import {
  presetPagesForTool,
  relatedTools,
  type SizePresetPage,
  type ToolDefinition,
  type VisibilityContext,
} from '@formtools/shared/tools';
import { maxBytesForKb, minBytesForKb } from '@formtools/shared/units';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { Container } from '@formtools/ui/components/container';
import { guideSlugsForTool } from '@/content/guides';
import { toolPageContent, type ToolPageContent } from '@/content/tools';
import { presetLinks, toolLinks } from '@/lib/catalog';
import { guideLinks } from '@/lib/guides';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import { faqNode, jsonLdGraph, organizationNode, webApplicationNode } from '@/lib/structured-data';
import { publicToolPage } from '@/lib/tool-pages';
import { BreadcrumbTrail } from './breadcrumb-trail';
import { JsonLd } from './json-ld';
import { NotFoundView, notFoundMetadata } from './not-found-view';
import { CardGrid, ChipList, FaqList, PageHeader, Section } from './page-parts';
import { PageReview } from './page-review';
import { ToolWorkspaceSlot } from './tool-workspace';

interface ResolvedPage {
  readonly tool: ToolDefinition;
  readonly preset: SizePresetPage | null;
  readonly content: ToolPageContent;
}

/** The page of a slug, or null while it does not exist in `locale` (`publicToolPage`). */
async function resolvePage(
  locale: Locale,
  slug: string,
  visibility: VisibilityContext,
): Promise<ResolvedPage | null> {
  const page = publicToolPage(slug, locale, visibility);
  if (page === null) return null;
  const messages = await getMessages({ locale });
  const content = toolPageContent(locale, slug, {
    settings: messages.workspace.settings,
    calculator: messages.workspace.calculator,
    presets: messages.workspace.presets,
  });
  if (content === null) return null;
  return { tool: page.tool, preset: page.kind === 'preset' ? page.preset : null, content };
}

export async function toolPageMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { settings, siteUrl, visibility } = await getPageContext();
  const page = await resolvePage(locale, slug, visibility);
  if (page === null) return notFoundMetadata();
  return pageMetadata({
    locale,
    path: ROUTES.tool(slug),
    title: page.content.title,
    description: page.content.description,
    siteUrl,
    settings,
  });
}

export async function ToolPage({
  locale,
  slug,
}: {
  readonly locale: Locale;
  readonly slug: string;
}) {
  const [{ settings, siteUrl, visibility }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  const page = await resolvePage(locale, slug, visibility);
  // A hidden tool (the passport photo maker before a preset is published) or a page that is not
  // built yet does not exist: the 404 view, prerendered with status 404 (ADR-0042).
  if (page === null) return <NotFoundView />;
  const { tool, preset, content } = page;
  const [related, sizes, presetTitle, guides] = await Promise.all([
    toolLinks(locale, relatedTools(tool.slug, visibility)),
    presetLinks(
      locale,
      presetPagesForTool(tool.slug).filter((size) => size.slug !== slug),
    ),
    preset === null ? Promise.resolve(null) : presetLinks(locale, [preset]),
    guideLinks(locale, guideSlugsForTool(tool.slug)),
  ]);
  const hub = tool.hubs[0];
  const toolName = t(`tools.${tool.slug}.name`);
  const toolHref = localizePath(locale, ROUTES.tool(tool.slug));
  const presetCrumb = presetTitle?.[0];

  return (
    <Container {...pageTypeAttribute(preset === null ? 'tool' : 'preset')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
          { name: t(`nav.hubs.${hub}`), href: localizePath(locale, ROUTES.hub(hub)) },
          { name: toolName, href: toolHref },
          ...(presetCrumb === undefined
            ? []
            : [{ name: presetCrumb.title, href: presetCrumb.href }]),
        ]}
      />
      <JsonLd
        data={jsonLdGraph([
          organizationNode(siteUrl, settings),
          webApplicationNode(siteUrl, {
            url: absoluteUrl(siteUrl, localizePath(locale, ROUTES.tool(slug))),
            name: presetCrumb?.title ?? toolName,
            description: content.answer,
            locale,
            category: tool.category,
          }),
          faqNode(content.faqs),
        ])}
      />
      <PageHeader title={content.h1} lead={content.answer} />
      <div id="tool" className="mt-6">
        <noscript>
          <p className="mb-4 rounded-md bg-warning-subtle px-4 py-3 text-sm font-medium text-warning">
            {t('toolPage.noscript')}
          </p>
        </noscript>
        <ToolWorkspaceSlot locale={locale} tool={tool} preset={preset} settings={settings} />
      </div>
      <div className="max-w-3xl">
        {content.intro === undefined ? null : (
          <p className="mt-14 text-lg text-pretty text-fg-muted">{content.intro}</p>
        )}
        <Section id="how-to" title={t('toolPage.howTo')}>
          <ol className="list-decimal space-y-3 pl-6 marker:font-semibold marker:text-fg-muted">
            {content.howTo.map((step) => (
              <li key={step} className="pl-1">
                {step}
              </li>
            ))}
          </ol>
        </Section>
        {preset === null ? null : (
          <Section id="spec" title={t('toolPage.specTitle')}>
            <PresetSpecTable locale={locale} preset={preset} />
          </Section>
        )}
        <Section
          id="why-fail"
          title={t(tool.category === 'calculator' ? 'toolPage.mistakes' : 'toolPage.whyFail')}
        >
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface-raised">
            {content.whyFail.map((item) => (
              <div key={item.problem} className="px-4 py-4">
                <dt className="font-medium">{item.problem}</dt>
                <dd className="mt-1 text-fg-muted">{item.fix}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <Section id="faq" title={t('toolPage.faq')}>
          <FaqList faqs={content.faqs} />
        </Section>
      </div>
      {related.length === 0 ? null : (
        <Section id="related" title={t('toolPage.related')}>
          <CardGrid
            columns={4}
            items={related.map((link) => ({
              key: link.slug,
              href: link.href,
              title: link.name,
              description: link.summary,
              icon: { tool: link.icon },
            }))}
          />
        </Section>
      )}
      {sizes.length === 0 ? null : (
        <Section id="sizes" title={t('toolPage.sizes')}>
          <ChipList
            items={sizes.map((size) => ({ key: size.slug, href: size.href, label: size.title }))}
          />
        </Section>
      )}
      {guides.length === 0 ? null : (
        <Section id="guides" title={t('pages.guides')}>
          <CardGrid
            columns={2}
            items={guides.map((guide) => ({
              key: guide.slug,
              href: guide.href,
              title: guide.title,
              description: guide.description,
              icon: { guide: true },
            }))}
          />
        </Section>
      )}
      <PageReview
        locale={locale}
        reviewed={preset?.lastReviewed ?? tool.lastReviewed}
        sources={content.sources}
      />
    </Container>
  );
}

/** What a size preset page sets, with the exact bytes the KB limits allow. */
async function PresetSpecTable({
  locale,
  preset,
}: {
  readonly locale: Locale;
  readonly preset: SizePresetPage;
}) {
  const t = await getTranslations({ locale });
  // Digits grouped as the workspace groups them, so "2,00,000 bytes" reads the same in both.
  const number = (value: number): string => formatNumber(value, LOCALE_META[locale].intlLocale);
  const rows: { readonly label: string; readonly value: string }[] = [];
  if (preset.maxKb !== null) {
    rows.push({
      label: t('toolPage.specMaxKb'),
      value: t('toolPage.specKbValue', {
        kb: number(preset.maxKb),
        bytes: number(maxBytesForKb(preset.maxKb)),
      }),
    });
  }
  if (preset.minKb !== null) {
    rows.push({
      label: t('toolPage.specMinKb'),
      value: t('toolPage.specKbValue', {
        kb: number(preset.minKb),
        bytes: number(minBytesForKb(preset.minKb)),
      }),
    });
  }
  if (preset.width !== null && preset.height !== null) {
    rows.push({
      label: t('toolPage.specPixels'),
      value: t('toolPage.specPixelsValue', {
        width: number(preset.width),
        height: number(preset.height),
      }),
    });
  }
  rows.push({
    label: t('toolPage.specFormat'),
    value: preset.kind === 'pdf-kb' ? KIND_LABELS.pdf : KIND_LABELS.jpeg,
  });
  return (
    <table className="w-full overflow-hidden rounded-lg border border-border text-left">
      <thead className="bg-surface-sunken text-sm text-fg-muted">
        <tr>
          <th scope="col" className="px-4 py-2 font-medium">
            {t('toolPage.specSetting')}
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            {t('toolPage.specValue')}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border bg-surface-raised">
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className="px-4 py-3 font-medium">
              {row.label}
            </th>
            <td className="px-4 py-3 tabular-nums">{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
