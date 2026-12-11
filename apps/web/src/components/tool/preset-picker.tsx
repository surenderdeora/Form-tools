'use client';

/**
 * The exam, passport and visa picker of a tool (AGENTS.md §6, ADR-0071): a searchable ARIA
 * combobox, in the command palette's pattern, over the published specs the tool can make.
 * Choosing one sets the tool's fields; the line under it gives the day the requirements were
 * verified and links to the preset's page with every file it asks for and the official source.
 */
import { BadgeCheck, ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  FieldError,
  FieldHint,
  FieldLabel,
  fieldControlClassName,
} from '@formtools/ui/components/field';
import { cx } from '@formtools/ui/cx';
import { findPresetChoices, type PresetChoice } from '@/lib/tool/preset-choices';
import type { PresetPicking } from './hooks';
import { useWorkspaceText } from './workspace-text';

/** Keeps the focus in the input while an option is pressed, so the list stays open for the click. */
function keepFocus(event: MouseEvent): void {
  event.preventDefault();
}

/** What the picker chooses: an exam or form (most tools), or a passport or visa photo. */
export type PresetPickerKind = 'form' | 'passport';

export function PresetPicker({
  id,
  picking,
  kind = 'form',
  problem = null,
}: {
  readonly id: string;
  readonly picking: PresetPicking;
  readonly kind?: PresetPickerKind;
  /** Why a choice is needed before files can be made; shown as the field's error. */
  readonly problem?: string | null;
}) {
  const text = useWorkspaceText();
  const all = text.messages.presets;
  const copy =
    kind === 'passport'
      ? {
          ...all,
          label: all.passportLabel,
          placeholder: all.passportPlaceholder,
          hint: all.passportHint,
          noResults: all.passportNoResults,
        }
      : all;
  const { choices, selected, choose } = picking;
  // What people type; null while they are not searching, when the input shows the choice.
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(() => findPresetChoices(choices, query ?? ''), [choices, query]);
  const activeIndex = results.length === 0 ? -1 : Math.min(active, results.length - 1);
  const expanded = open && results.length > 0;
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const optionId = (index: number) => `${id}-option-${String(index)}`;

  useEffect(() => {
    if (!expanded || activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' });
  });

  const close = () => {
    setOpen(false);
    setQuery(null);
    setActive(0);
  };

  const pick = (choice: PresetChoice) => {
    choose(choice);
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (!open && query === null) return;
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!expanded) {
        setOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter' && expanded) {
      const choice = results[activeIndex];
      if (choice === undefined) return;
      event.preventDefault();
      pick(choice);
    }
  };

  const typed = query?.trim() ?? '';
  const announcement = typed === '' ? '' : text.format(copy.results, { count: results.length });

  return (
    <div>
      <FieldLabel htmlFor={id} className="text-sm">
        {copy.label}
      </FieldLabel>
      <div className="relative mt-1.5">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-invalid={problem === null ? undefined : true}
          aria-describedby={problem === null ? hintId : `${errorId} ${hintId}`}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder={copy.placeholder}
          value={query ?? selected?.label ?? ''}
          onFocus={(event) => {
            event.currentTarget.select();
            setOpen(true);
          }}
          onClick={() => {
            setOpen(true);
          }}
          onBlur={close}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className={fieldControlClassName({ invalid: problem !== null, className: 'h-12 pr-10' })}
        />
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle"
        />
        {/* Focus stays in the input (aria-activedescendant); options are buttons outside the
            tab order, pressed without taking the focus. */}
        <div
          id={listId}
          role="listbox"
          aria-label={copy.label}
          hidden={!expanded}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-border bg-surface-raised p-1 shadow-lg"
        >
          {expanded
            ? results.map((choice, index) => (
                <button
                  key={choice.key}
                  id={optionId(index)}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === activeIndex}
                  onMouseDown={keepFocus}
                  onPointerMove={() => {
                    if (index !== activeIndex) setActive(index);
                  }}
                  onClick={() => {
                    pick(choice);
                  }}
                  className={cx(
                    'flex min-h-11 w-full cursor-pointer items-center rounded-md px-3 py-2 text-start text-sm text-fg',
                    index === activeIndex ? 'bg-accent-subtle' : undefined,
                  )}
                >
                  {choice.label}
                </button>
              ))
            : null}
        </div>
      </div>
      {selected === null ? (
        <FieldHint id={hintId}>
          {typed !== '' && results.length === 0
            ? text.format(copy.noResults, { query: typed })
            : copy.hint}
        </FieldHint>
      ) : (
        <p id={hintId} className="mt-1.5 flex items-start gap-1.5 text-sm text-fg-muted">
          <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
          <span>
            {text.format(copy.chosen, { date: selected.verified })}{' '}
            <a
              href={selected.href}
              className="font-medium text-accent-text underline underline-offset-2"
            >
              {copy.page}
            </a>
          </span>
        </p>
      )}
      {problem === null ? null : <FieldError id={errorId}>{problem}</FieldError>}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
