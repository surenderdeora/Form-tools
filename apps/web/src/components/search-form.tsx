import { Search } from 'lucide-react';
import type { AppPath } from '@formtools/shared/routes';
import { buttonClassName } from '@formtools/ui/components/button';

/** Longest query the search page accepts (longer input is cut, never sent anywhere). */
export const SEARCH_QUERY_MAX_LENGTH = 100;

export interface SearchFormLabels {
  readonly label: string;
  readonly submit: string;
}

/**
 * Plain GET form to the search page (`?q=`): no JavaScript, so it works everywhere and adds
 * nothing to the bundle of the pages that include it (the 404 page ships with every route).
 */
export function SearchForm({
  action,
  labels,
  defaultValue,
  id,
}: {
  /** Localized /search path. */
  readonly action: AppPath;
  readonly labels: SearchFormLabels;
  readonly defaultValue?: string;
  /** Unique id for the input on the page. */
  readonly id: string;
}) {
  return (
    <form action={action} method="get" role="search" className="flex w-full max-w-xl gap-2">
      <label htmlFor={id} className="sr-only">
        {labels.label}
      </label>
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-fg-subtle"
        />
        <input
          id={id}
          name="q"
          type="search"
          defaultValue={defaultValue}
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 w-full rounded-md border border-border-strong bg-surface-raised ps-10 pe-3 text-base text-fg shadow-xs placeholder:text-fg-subtle focus-visible:border-accent"
        />
      </div>
      <button type="submit" className={buttonClassName({ size: 'lg' })}>
        {labels.submit}
      </button>
    </form>
  );
}
