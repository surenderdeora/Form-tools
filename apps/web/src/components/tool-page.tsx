/**
 * Tool and size preset pages (AGENTS.md §5, §8; ADR-0064). Everything people read is server
 * HTML in this order: the H1, a one-sentence answer, the tool (above the fold on phones), how to
 * use it, what the page sets (size presets), why uploads fail, questions, related tools, ready-
 * made sizes, then when the page was last reviewed and its sources. The workspace hydrates on
 * top; without JavaScript the copy stays readable and a note explains the tool needs it.
 */
import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { getMessages, getTranslations } from 'next-intl/server';
import { formatDisplayDay } from '@formtools/shared/dates';
import { LOCALE_META, type Locale } from '@formtools/shared/i18n';
import { formatNumber } from '@formtools/shared/i18n/format';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import {
  isToolVisible,
  presetPagesForTool,
  relatedTools,
  resolveToolPage,
  type SizePresetPage,
  type ToolDefinition,
} from '@formtools/shared/tools';
import { maxBytesForKb, minBytesForKb } from '@formtools/shared/units';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { Container } from '@formtools/ui/components/container';
import { toolPageContent, type ToolPageContent } from '@/content/tools';
import { presetLinks, toolLinks } from '@/lib/catalog';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import { BreadcrumbTrail } from './breadcrumb-trail';
import { NotFoundView, notFoundMetadata } from './not-found-view';
import { CardGrid, ChipList, FaqList, PageHeader, Section } from './page-parts';
import { hasWorkspace, ToolWorkspaceSlot } from './tool-workspace';

interface ResolvedPage {
  readonly tool: ToolDefinition;
  readonly preset: SizePresetPage | null;
  readonly content: ToolPageContent;
}

/** The page of a slug, or null while it has no copy in `locale` or its tool no workspace. */
async function resolvePage(locale: Locale, slug: string): Promise<ResolvedPage | null> {
  const page = resolveToolPage(slug);
  if (page === null || !hasWorkspace(page.tool)) return null;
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
  const [{ settings, siteUrl, visibility }, page] = await Promise.all([
    getPageContext(),
    resolvePage(locale, slug),
  ]);
  if (page === null || !isToolVisible(page.tool, visibility)) return notFoundMetadata();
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
  const [{ settings, siteUrl, visibility }, page, t] = await Promise.all([
    getPageContext(),
    resolvePage(locale, slug),
    getTranslations({ locale }),
  ]);
  // A hidden tool (the passport photo maker before a preset is published) or a page that is not
  // built yet does not exist: the 404 view, prerendered with status 404 (ADR-0042).
  if (page === null || !isToolVisible(page.tool, visibility)) return <NotFoundView />;
  const { tool, preset, content } = page;
  const [related, sizes, presetTitle] = await Promise.all([
    toolLinks(locale, relatedTools(tool.slug, visibility)),
    presetLinks(
      locale,
      presetPagesForTool(tool.slug).filter((size) => size.slug !== slug),
    ),
    preset === null ? Promise.resolve(null) : presetLinks(locale, [preset]),
  ]);
  const hub = tool.hubs[0];
  const toolName = t(`tools.${tool.slug}.name`);
  const toolHref = localizePath(locale, ROUTES.tool(tool.slug));
  const reviewed = formatDisplayDay(preset?.lastReviewed ?? tool.lastReviewed, locale);

  return (
    <Container {...pageTypeAttribute(preset === null ? 'tool' : 'preset')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
          { name: t(`nav.hubs.${hub}`), href: localizePath(locale, ROUTES.hub(hub)) },
          { name: toolName, href: toolHref },
          ...(presetTitle?.[0] === undefined
            ? []
            : [{ name: presetTitle[0].title, href: presetTitle[0].href }]),
        ]}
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
      <footer className="mt-14 border-t border-border pt-6 text-sm text-fg-muted">
        {reviewed === null ? null : <p>{t('common.lastReviewed', { date: reviewed })}</p>}
        {content.sources.length === 0 ? null : (
          <div className="mt-4">
            <h2 className="font-semibold text-fg">{t('toolPage.sources')}</h2>
            <ul className="mt-2 space-y-2">
              {content.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 font-medium text-accent-text underline underline-offset-2 sm:min-h-0"
                  >
                    {source.label}
                    <ExternalLink aria-hidden="true" className="size-4" />
                    <span className="sr-only">{t('common.newTab')}</span>
                  </a>
                  <span className="ml-2">
                    {t('toolPage.sourceVerified', {
                      date: formatDisplayDay(source.verifiedOn, locale) ?? source.verifiedOn,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </footer>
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
