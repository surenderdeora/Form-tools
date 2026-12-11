/**
 * The end of a page that states facts (AGENTS.md §0.5, §8): the day its copy was last reviewed
 * and the official sources it relies on, each with the day it was checked. Tool and guide pages
 * share it, so both say it the same way.
 */
import { ExternalLink } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { formatDisplayDay, type DayKey } from '@formtools/shared/dates';
import type { Locale } from '@formtools/shared/i18n';
import type { SourceLink } from '@formtools/shared/schemas/content';

export async function PageReview({
  locale,
  reviewed,
  sources,
}: {
  readonly locale: Locale;
  readonly reviewed: DayKey;
  readonly sources: readonly SourceLink[];
}) {
  const t = await getTranslations({ locale });
  const reviewedOn = formatDisplayDay(reviewed, locale);
  return (
    <footer className="mt-14 border-t border-border pt-6 text-sm text-fg-muted">
      {reviewedOn === null ? null : <p>{t('common.lastReviewed', { date: reviewedOn })}</p>}
      {sources.length === 0 ? null : (
        <div className="mt-4">
          <h2 className="font-semibold text-fg">{t('toolPage.sources')}</h2>
          <ul className="mt-2 space-y-2">
            {sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 font-medium text-accent-text underline underline-offset-2 sm:min-h-0"
                >
                  {source.label}
                  <ExternalLink aria-hidden="true" className="size-4" />
                  <span className="sr-only"> {t('common.newTab')}</span>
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
  );
}
