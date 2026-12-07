'use client';

import { useSearchParams } from 'next/navigation';
import { SEARCH_QUERY_PARAM, type AppPath } from '@formtools/shared/routes';
import { fillPlaceholders } from '@/lib/placeholders';
import { searchEntries, type SearchEntry } from '@/lib/search';
import { CardGrid } from './page-parts';
import { SEARCH_QUERY_MAX_LENGTH, SearchForm, type SearchFormLabels } from './search-form';

/** The search page lists more matches than the palette. */
const SEARCH_PAGE_RESULT_LIMIT = 24;

export interface SearchResultsLabels extends SearchFormLabels {
  /** Contains `{query}`. */
  readonly resultsFor: string;
  /** Contains `{query}`. */
  readonly empty: string;
}

/**
 * The query lives in the address (`?q=`), so the page itself stays static: results are worked
 * out in the browser from the same index as the command palette.
 */
export function SearchResults({
  action,
  entries,
  labels,
}: {
  readonly action: AppPath;
  readonly entries: readonly SearchEntry[];
  readonly labels: SearchResultsLabels;
}) {
  const query = (useSearchParams().get(SEARCH_QUERY_PARAM) ?? '')
    .slice(0, SEARCH_QUERY_MAX_LENGTH)
    .trim();
  const results = query === '' ? [] : searchEntries(entries, query, SEARCH_PAGE_RESULT_LIMIT);

  return (
    <>
      <SearchForm
        key={query}
        id="search-page-query"
        action={action}
        labels={labels}
        defaultValue={query}
      />
      {query === '' ? null : (
        <section aria-labelledby="search-results-heading" className="mt-10">
          <h2
            id="search-results-heading"
            aria-live="polite"
            className="text-xl font-semibold tracking-tight sm:text-2xl"
          >
            {fillPlaceholders(labels.resultsFor, { query })}
          </h2>
          <div className="mt-5">
            {results.length === 0 ? (
              <p className="max-w-2xl text-fg-muted">{fillPlaceholders(labels.empty, { query })}</p>
            ) : (
              <CardGrid
                items={results.map((entry) => ({
                  key: entry.id,
                  href: entry.href,
                  title: entry.title,
                  description: entry.description,
                  icon: { tool: entry.icon },
                }))}
              />
            )}
          </div>
        </section>
      )}
    </>
  );
}
