'use client';

import { CornerDownLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Dialog, DialogContent } from '@formtools/ui/components/dialog';
import { ToolIcon } from '@formtools/ui/components/tool-icon';
import { cx } from '@formtools/ui/cx';
import { fillPlaceholders } from '@/lib/placeholders';
import {
  PALETTE_RESULT_LIMIT,
  popularEntries,
  searchEntries,
  type SearchEntry,
} from '@/lib/search';

export interface PaletteLabels {
  readonly title: string;
  readonly close: string;
  readonly inputLabel: string;
  readonly placeholder: string;
  readonly popular: string;
  readonly results: string;
  /** Contains `{query}`. */
  readonly noResults: string;
  readonly kindTool: string;
  readonly kindPreset: string;
  readonly hint: string;
  /** Announcements for 0…PALETTE_RESULT_LIMIT results (index = count), with plural rules. */
  readonly resultCounts: readonly string[];
}

/**
 * Command palette (AGENTS.md §5): an ARIA combobox with a listbox of tools and ready-made
 * sizes, keyboard driven (↑ ↓ Enter Esc). Loaded on first use by CommandPaletteHost.
 */
export default function CommandPalette({
  open,
  onOpenChange,
  entries,
  labels,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly entries: readonly SearchEntry[];
  readonly labels: PaletteLabels;
}) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const trimmed = query.trim();
  const results = useMemo(
    () =>
      trimmed === ''
        ? popularEntries(entries, PALETTE_RESULT_LIMIT)
        : searchEntries(entries, trimmed, PALETTE_RESULT_LIMIT),
    [entries, trimmed],
  );
  const activeIndex = results.length === 0 ? -1 : Math.min(active, results.length - 1);
  const optionId = (index: number) => `${listId}-option-${index}`;

  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' });
  });

  const close = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setQuery('');
      setActive(0);
    }
  };

  const go = (entry: SearchEntry) => {
    close(false);
    router.push(entry.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((activeIndex + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((activeIndex - 1 + results.length) % results.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(results.length - 1);
    } else if (event.key === 'Enter') {
      const entry = results[activeIndex];
      if (entry === undefined) return;
      event.preventDefault();
      go(entry);
    }
  };

  const heading = trimmed === '' ? labels.popular : labels.results;
  const announcement = trimmed === '' ? '' : (labels.resultCounts[results.length] ?? '');

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        title={labels.title}
        hideTitle
        closeLabel={labels.close}
        className="top-[10vh]"
      >
        <div className="border-b border-border p-3 pr-14">
          <input
            type="search"
            role="combobox"
            aria-label={labels.inputLabel}
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex < 0 ? undefined : optionId(activeIndex)}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={labels.placeholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="h-11 w-full rounded-md bg-transparent px-2 text-base text-fg placeholder:text-fg-subtle focus:outline-none"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-fg-muted">
              {fillPlaceholders(labels.noResults, { query: trimmed })}
            </p>
          ) : (
            <>
              <p aria-hidden="true" className="px-3 pt-1 pb-2 text-xs font-medium text-fg-subtle">
                {heading}
              </p>
              {/* Focus stays in the input (aria-activedescendant); options are native buttons
                  outside the tab order, so pointer activation needs no extra key handling. */}
              <div id={listId} role="listbox" aria-label={heading}>
                {results.map((entry, index) => (
                  <button
                    key={entry.id}
                    id={optionId(index)}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={index === activeIndex}
                    onPointerMove={() => {
                      if (index !== activeIndex) setActive(index);
                    }}
                    onClick={() => {
                      go(entry);
                    }}
                    className={cx(
                      'flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-start',
                      index === activeIndex ? 'bg-accent-subtle' : undefined,
                    )}
                  >
                    <ToolIcon name={entry.icon} className="size-5 shrink-0 text-accent-text" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">
                        {entry.title}
                      </span>
                      <span className="block truncate text-xs text-fg-muted">
                        {entry.description}
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-xs text-fg-subtle sm:block">
                      {entry.kind === 'tool' ? labels.kindTool : labels.kindPreset}
                    </span>
                    {index === activeIndex ? (
                      <CornerDownLeft
                        aria-hidden="true"
                        className="size-4 shrink-0 text-fg-subtle"
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <p className="hidden border-t border-border px-4 py-2.5 text-xs text-fg-subtle sm:block">
          {labels.hint}
        </p>
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </DialogContent>
    </Dialog>
  );
}
