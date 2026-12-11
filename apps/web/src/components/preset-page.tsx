/**
 * Exam, passport and visa pages (AGENTS.md §5, §8; ADR-0071). Everything people read is server
 * HTML, in this order: the H1, a one-line answer with each file's format, size and dimensions,
 * who sets the requirements and the official source with the day they were checked, then one
 * section per file with its requirements and the tool that makes it, set up from them; then why
 * uploads get rejected, questions, related tools and other presets. A text the admin left empty
 * in a locale is shown in English and marked as English (WCAG 3.1.2). Exam, passport and visa
 * pages share the page type `exam`.
 */
import { BadgeCheck, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { formatDisplayDay } from '@formtools/shared/dates';
import { DEFAULT_LOCALE, LOCALE_META, type Locale } from '@formtools/shared/i18n';
import { formatNumber } from '@formtools/shared/i18n/format';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import {
  localizePath,
  presetHub,
  presetPath,
  ROUTES,
  type AppPath,
  type PresetHub,
} from '@formtools/shared/routes';
import { localizedPart, pickLocalized, type LocalizedText } from '@formtools/shared/schemas/common';
import type { PresetSpec, PublicPreset, SpecKind } from '@formtools/shared/schemas/presets';
import { SEO_LIMITS } from '@formtools/shared/seo';
import { getTool, isToolVisible, type ToolSlug } from '@formtools/shared/tools';
import { maxBytesForKb, minBytesForKb } from '@formtools/shared/units';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { Container } from '@formtools/ui/components/container';
import { toolLinks } from '@/lib/catalog';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import {
  fileKindsOf,
  firstThatFits,
  fittingTitle,
  otherPresets,
  presetFileTool,
  presetOfPage,
  type PresetPageTool,
} from '@/lib/preset-page';
import { getPublishedPresets, presetChoiceText } from '@/lib/presets';
import { faqNode, jsonLdGraph } from '@/lib/structured-data';
import { workspaceText } from '@/lib/tool/page-text';
import {
  presetChoiceKey,
  presetChoices,
  specKindLabel,
  type PresetChoice,
} from '@/lib/tool/preset-choices';
import { BreadcrumbTrail } from './breadcrumb-trail';
import { JsonLd } from './json-ld';
import { NotFoundView, notFoundMetadata } from './not-found-view';
import { CardGrid, ChipList, FaqList, PageHeader, Section, type FaqItem } from './page-parts';
import { hasPresetFileWorkspace, PresetFileWorkspace } from './tool-workspace';
import { WorkspaceTextProvider } from './tool/workspace-text';

type Translator = Awaited<ReturnType<typeof getTranslations<never>>>;

/** Other presets of the hub linked at the end of the page. */
const OTHER_PRESET_COUNT = 12;

/** The published presets of a hub, for `generateStaticParams` (none while the API is down). */
export async function presetPageParams(hub: PresetHub): Promise<{ slug: string }[]> {
  return (await getPublishedPresets())
    .filter((preset) => presetHub(preset.kind) === hub)
    .map((preset) => ({ slug: preset.slug }));
}

export interface PresetCopy {
  readonly name: string;
  readonly h1: string;
  /** Within the title limit, naming fewer kinds of file when all do not fit. */
  readonly title: string;
  readonly description: string;
  /** Each file's format, size and dimensions, in one line. */
  readonly answer: string;
}

/** How a page in `locale` writes numbers, formats, sizes and dimensions. */
function specWords(t: Translator, locale: Locale) {
  /** Digits grouped as the tools group them, so a page and its tool always agree. */
  const number = (value: number): string => formatNumber(value, LOCALE_META[locale].intlLocale);
  /**
   * A list as people write it in `locale`, from the catalog rather than Intl.ListFormat, whose
   * Hindi puts a comma before और.
   */
  const list = (names: readonly string[], join: 'listAnd' | 'listOr'): string => {
    const last = names[names.length - 1] ?? '';
    if (names.length < 2) return last;
    const items = names.slice(0, -1).join(t('presetPage.listSeparator'));
    return t(`presetPage.${join}`, { items, last });
  };
  /** "JPG or PNG". */
  const formats = (spec: PresetSpec): string =>
    list(
      spec.formats.map((format) => KIND_LABELS[format]),
      'listOr',
    );
  /** "photo, signature and document". */
  const files = (kinds: readonly SpecKind[]): string =>
    list(
      kinds.map((kind) => t(`presetPage.files.${kind}`)),
      'listAnd',
    );
  /** "15–40 KB", "up to 300 KB" or "at least 10 KB"; null without a limit. */
  const size = ({ minKb, maxKb }: PresetSpec): string | null => {
    if (minKb !== null && maxKb !== null) {
      return t('presetPage.kbBetween', { min: number(minKb), max: number(maxKb) });
    }
    if (maxKb !== null) return t('presetPage.kbUpTo', { max: number(maxKb) });
    if (minKb !== null) return t('presetPage.kbAtLeast', { min: number(minKb) });
    return null;
  };
  /** The sides in pixels, or null when the spec gives none. */
  const pixels = ({ widthPx: width, heightPx: height }: PresetSpec): string | null => {
    if (width !== null && height !== null) {
      return t('presetPage.pixels', { width: number(width), height: number(height) });
    }
    if (width !== null) return t('presetPage.pixelsWide', { width: number(width) });
    if (height !== null) return t('presetPage.pixelsHigh', { height: number(height) });
    return null;
  };
  /** The sides in millimetres, or null when the spec gives none. */
  const millimetres = ({ widthMm: width, heightMm: height }: PresetSpec): string | null => {
    if (width !== null && height !== null) {
      return t('presetPage.millimetres', { width: number(width), height: number(height) });
    }
    if (width !== null) return t('presetPage.millimetresWide', { width: number(width) });
    if (height !== null) return t('presetPage.millimetresHigh', { height: number(height) });
    return null;
  };
  /** Format, size and dimensions, as the one-line answer gives them. */
  const summary = (spec: PresetSpec): string =>
    [formats(spec), size(spec), pixels(spec) ?? millimetres(spec)]
      .filter((part) => part !== null)
      .join(', ');
  return { number, formats, files, pixels, millimetres, summary };
}

/** The words of a preset's page: its name, H1, title, description and one-line answer. */
export async function presetCopy(locale: Locale, preset: PublicPreset): Promise<PresetCopy> {
  const [t, text] = await Promise.all([getTranslations({ locale }), presetChoiceText(locale)]);
  const words = specWords(t, locale);
  const name = pickLocalized(preset.name, locale);
  const kinds = fileKindsOf(preset);
  const titleOf = (some: readonly SpecKind[]): string =>
    t('presetPage.title', { name, files: words.files(some) });
  const answer = preset.specs
    .map((spec) =>
      t('presetPage.answerItem', {
        kind: specKindLabel(preset.specs, spec, text),
        details: words.summary(spec),
      }),
    )
    .join(' ');
  const checked = t('presetPage.metaChecked', {
    date: formatDisplayDay(preset.verifiedOn, locale) ?? preset.verifiedOn,
  });
  return {
    name,
    h1: titleOf(kinds),
    title: fittingTitle(kinds, titleOf, name, SEO_LIMITS.titleMax),
    description: firstThatFits(
      [
        `${answer} ${checked}`,
        answer,
        t('presetPage.metaDescription', { name, files: words.files(kinds) }),
      ],
      SEO_LIMITS.descriptionMax,
    ),
    answer,
  };
}

/** The published preset of a page and every published preset, or null when it has none. */
async function resolvePreset(
  hub: PresetHub,
  slug: string,
): Promise<{ readonly preset: PublicPreset; readonly presets: readonly PublicPreset[] } | null> {
  const presets = await getPublishedPresets();
  const preset = presetOfPage(presets, hub, slug);
  return preset === null ? null : { preset, presets };
}

export async function presetPageMetadata(
  hub: PresetHub,
  locale: Locale,
  slug: string,
): Promise<Metadata> {
  const [{ settings, siteUrl }, found] = await Promise.all([
    getPageContext(),
    resolvePreset(hub, slug),
  ]);
  if (found === null) return notFoundMetadata();
  const copy = await presetCopy(locale, found.preset);
  return pageMetadata({
    locale,
    path: presetPath(found.preset.kind, found.preset.slug),
    title: copy.title,
    description: copy.description,
    siteUrl,
    settings,
  });
}

/** `lang` for a text shown in another language than the page's, so screen readers switch. */
function langOf(shown: Locale, page: Locale): string | undefined {
  return shown === page ? undefined : LOCALE_META[shown].htmlLang;
}

/** A question and its answer in one language: the page's when it has both, otherwise English. */
function faqIn(
  faq: { readonly question: LocalizedText; readonly answer: LocalizedText },
  locale: Locale,
): FaqItem {
  const complete =
    localizedPart(faq.question, locale).locale === locale &&
    localizedPart(faq.answer, locale).locale === locale;
  const shown = complete ? locale : DEFAULT_LOCALE;
  const lang = langOf(shown, locale);
  return {
    question: pickLocalized(faq.question, shown),
    answer: pickLocalized(faq.answer, shown),
    ...(lang === undefined ? {} : { lang }),
  };
}

interface PresetFile {
  readonly index: number;
  readonly spec: PresetSpec;
  readonly label: string;
  /** The tool that makes it and the choice it is set up from; null when no tool can. */
  readonly maker: { readonly tool: PresetPageTool; readonly choice: PresetChoice } | null;
}

export async function PresetPage({
  hub,
  locale,
  slug,
}: {
  readonly hub: PresetHub;
  readonly locale: Locale;
  readonly slug: string;
}) {
  const [{ settings, siteUrl, visibility }, found, t] = await Promise.all([
    getPageContext(),
    resolvePreset(hub, slug),
    getTranslations({ locale }),
  ]);
  // The proxy lets only published presets through (ADR-0071); one archived since then is gone.
  if (found === null) return <NotFoundView />;
  const { preset, presets } = found;
  const [copy, text, workspaceTexts] = await Promise.all([
    presetCopy(locale, preset),
    presetChoiceText(locale),
    workspaceText(locale),
  ]);
  const usable = (tool: PresetPageTool): boolean => {
    const definition = getTool(tool);
    return isToolVisible(definition, visibility) && hasPresetFileWorkspace(definition);
  };
  const files = preset.specs.map((spec, index): PresetFile => {
    const tool = presetFileTool(spec, preset, usable);
    const key = presetChoiceKey(preset.slug, index);
    const choice =
      tool === null
        ? undefined
        : presetChoices(tool, [preset], text).find((candidate) => candidate.key === key);
    return {
      index,
      spec,
      label: specKindLabel(preset.specs, spec, text),
      maker: tool === null || choice === undefined ? null : { tool, choice },
    };
  });
  const madeWith = [...new Set(files.flatMap((file) => (file.maker ? [file.maker.tool] : [])))];
  // The size checker checks any picture against the requirements, so it is linked for images.
  const checker: ToolSlug = 'image-size-checker';
  const hasImages = preset.specs.some((spec) => spec.formats.some((format) => format !== 'pdf'));
  const related = await toolLinks(
    locale,
    [...madeWith, ...(hasImages ? [checker] : [])]
      .map((slug) => getTool(slug))
      .filter((tool) => isToolVisible(tool, visibility)),
  );
  const faqs = preset.faqs.map((faq) => faqIn(faq, locale));
  const rejections = preset.rejectionReasons.map((reason) => localizedPart(reason, locale));
  const others = otherPresets(presets, preset, OTHER_PRESET_COUNT);
  const href = (path: AppPath): AppPath => localizePath(locale, path);
  const verifiedOn = formatDisplayDay(preset.verifiedOn, locale) ?? preset.verifiedOn;

  return (
    <Container {...pageTypeAttribute('exam')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: href(ROUTES.home()) },
          { name: t(`nav.hubs.${hub}`), href: href(ROUTES.hub(hub)) },
          { name: copy.name, href: href(presetPath(preset.kind, preset.slug)) },
        ]}
      />
      {faqs.length === 0 ? null : <JsonLd data={jsonLdGraph([faqNode(faqs)])} />}
      <PageHeader title={copy.h1} lead={copy.answer}>
        <div className="mt-5 max-w-2xl space-y-2 text-fg-muted">
          <p className="flex items-start gap-2">
            <BadgeCheck aria-hidden="true" className="mt-1 size-4 shrink-0 text-success" />
            <span>
              {t('presetPage.body', { body: pickLocalized(preset.conductingBody, locale) })}{' '}
              {t.rich('presetPage.verified', {
                title: preset.sourceTitle,
                date: verifiedOn,
                link: (chunks) => (
                  <a
                    href={preset.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-accent-text underline underline-offset-2"
                  >
                    {chunks}
                    <ExternalLink aria-hidden="true" className="size-4" />
                    <span className="sr-only">{t('common.newTab')}</span>
                  </a>
                ),
              })}
            </span>
          </p>
          <p>{t('presetPage.confirm')}</p>
        </div>
      </PageHeader>
      <noscript>
        <p className="mt-6 rounded-md bg-warning-subtle px-4 py-3 text-sm font-medium text-warning">
          {t('toolPage.noscript')}
        </p>
      </noscript>
      <WorkspaceTextProvider value={workspaceTexts}>
        {files.map(({ index, spec, label, maker }) => (
          <Section key={index} id={`file-${String(index + 1)}`} title={label}>
            <div className="max-w-3xl">
              <SpecTable locale={locale} spec={spec} />
            </div>
            {maker === null ? (
              <p className="mt-6 max-w-3xl text-fg-muted">{t('presetPage.noTool')}</p>
            ) : (
              <>
                <p className="mt-6 max-w-3xl text-fg-muted">
                  {t.rich('presetPage.toolLead', {
                    name: t(`tools.${maker.tool}.name`),
                    tool: (chunks) => (
                      <Link
                        href={href(ROUTES.tool(maker.tool))}
                        className="font-medium text-accent-text underline underline-offset-2"
                      >
                        {chunks}
                      </Link>
                    ),
                  })}
                </p>
                <div className="mt-4">
                  <PresetFileWorkspace
                    tool={maker.tool}
                    choice={maker.choice}
                    settings={settings}
                  />
                </div>
              </>
            )}
          </Section>
        ))}
      </WorkspaceTextProvider>
      <div className="max-w-3xl">
        {rejections.length === 0 ? null : (
          <Section id="rejections" title={t('presetPage.rejections')}>
            <ul className="list-disc space-y-2 pl-6 marker:text-fg-muted">
              {rejections.map((reason) => (
                <li key={reason.text} lang={langOf(reason.locale, locale)} className="pl-1">
                  {reason.text}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {faqs.length === 0 ? null : (
          <Section id="faq" title={t('toolPage.faq')}>
            <FaqList faqs={faqs} />
          </Section>
        )}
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
      {others.length === 0 ? null : (
        <Section id="others" title={t(`presetPage.others.${hub}`)}>
          <ChipList
            items={others.map((other) => ({
              key: other.slug,
              href: href(presetPath(other.kind, other.slug)),
              label: pickLocalized(other.name, locale),
            }))}
          />
        </Section>
      )}
    </Container>
  );
}

/** One file's requirements as the official source states them, with the exact bytes. */
async function SpecTable({ locale, spec }: { readonly locale: Locale; readonly spec: PresetSpec }) {
  const t = await getTranslations({ locale });
  const words = specWords(t, locale);
  const rows: { readonly label: string; readonly value: string; readonly lang?: string }[] = [
    { label: t('toolPage.specFormat'), value: words.formats(spec) },
  ];
  if (spec.maxKb !== null) {
    rows.push({
      label: t('toolPage.specMaxKb'),
      value: t('toolPage.specKbValue', {
        kb: words.number(spec.maxKb),
        bytes: words.number(maxBytesForKb(spec.maxKb)),
      }),
    });
  }
  if (spec.minKb !== null) {
    rows.push({
      label: t('toolPage.specMinKb'),
      value: t('toolPage.specKbValue', {
        kb: words.number(spec.minKb),
        bytes: words.number(minBytesForKb(spec.minKb)),
      }),
    });
  }
  const pixels = words.pixels(spec);
  if (pixels !== null) rows.push({ label: t('toolPage.specPixels'), value: pixels });
  const millimetres = words.millimetres(spec);
  if (millimetres !== null) {
    rows.push({ label: t('presetPage.specMillimetres'), value: millimetres });
  }
  if (spec.dpi !== null) {
    rows.push({
      label: t('presetPage.specDpi'),
      value: t('presetPage.specDpiValue', { dpi: words.number(spec.dpi) }),
    });
  }
  if (spec.background !== null) {
    rows.push({
      label: t('presetPage.specBackground'),
      value: t(`presetPage.backgrounds.${spec.background}`),
    });
  }
  if (spec.notes !== null) {
    const notes = localizedPart(spec.notes, locale);
    const lang = langOf(notes.locale, locale);
    rows.push({
      label: t('presetPage.specNotes'),
      value: notes.text,
      ...(lang === undefined ? {} : { lang }),
    });
  }
  return (
    <table className="w-full overflow-hidden rounded-lg border border-border text-left">
      <thead className="bg-surface-sunken text-sm text-fg-muted">
        <tr>
          <th scope="col" className="px-4 py-2 font-medium">
            {t('presetPage.specRequirement')}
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
            <td lang={row.lang} className="px-4 py-3 tabular-nums">
              {row.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
