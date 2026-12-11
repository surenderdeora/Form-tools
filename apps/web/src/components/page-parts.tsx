/**
 * Building blocks shared by public pages: breadcrumbs, page header, sections, link cards, chips
 * and the FAQ list. All are server components that render plain HTML (readable without JS).
 */
import { BookOpenText, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { AppPath, Hub } from '@formtools/shared/routes';
import { HubIcon, ToolIcon } from '@formtools/ui/components/tool-icon';
import { cx } from '@formtools/ui/cx';
import type { ToolIcon as ToolIconName } from '@formtools/shared/tools';
import type { Faq } from '@/lib/structured-data';

export interface BreadcrumbItem {
  readonly name: string;
  /** Localized path. */
  readonly href: AppPath;
}

/** Trail of links; the last item is the current page (AGENTS.md §6, §8). */
export function Breadcrumbs({
  label,
  items,
}: {
  readonly label: string;
  readonly items: readonly BreadcrumbItem[];
}) {
  return (
    <nav aria-label={label} className="pt-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-fg-muted">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={item.href} className="flex items-center gap-1">
              {last ? (
                <span aria-current="page" className="py-2 text-fg">
                  {item.name}
                </span>
              ) : (
                <>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center rounded-sm hover:text-fg sm:min-h-9"
                  >
                    {item.name}
                  </Link>
                  <ChevronRight aria-hidden="true" className="size-4 text-fg-subtle" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageHeader({
  title,
  lead,
  children,
}: {
  readonly title: string;
  readonly lead?: string;
  readonly children?: ReactNode;
}) {
  return (
    <div className="pt-6 pb-2 sm:pt-10">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h1>
      {lead === undefined ? null : (
        <p className="mt-3 max-w-2xl text-lg text-pretty text-fg-muted">{lead}</p>
      )}
      {children}
    </div>
  );
}

export function Section({
  id,
  title,
  children,
  className,
}: {
  readonly id: string;
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cx('mt-14', className)}>
      <h2 id={id} className="text-xl font-semibold tracking-tight sm:text-2xl">
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export interface CardLink {
  readonly key: string;
  readonly href: string;
  readonly title: string;
  readonly description: string;
  readonly icon: { readonly tool: ToolIconName } | { readonly hub: Hub } | { readonly guide: true };
  readonly meta?: string;
}

/** A card's decorative icon: a tool's, a hub's, or the book that marks a guide. */
function CardIcon({ icon }: { readonly icon: CardLink['icon'] }) {
  if ('tool' in icon) return <ToolIcon name={icon.tool} className="size-5" />;
  if ('hub' in icon) return <HubIcon hub={icon.hub} className="size-5" />;
  return <BookOpenText aria-hidden="true" focusable="false" className="size-5" />;
}

/** Grid of cards; the whole card is the link, with the title as its accessible name. */
export function CardGrid({
  items,
  columns = 3,
}: {
  readonly items: readonly CardLink[];
  readonly columns?: 2 | 3 | 4;
}) {
  return (
    <ul
      className={cx(
        'grid gap-3 sm:grid-cols-2',
        columns === 3 && 'lg:grid-cols-3',
        columns === 4 && 'lg:grid-cols-4',
      )}
    >
      {items.map((item) => (
        <li key={item.key}>
          <Link
            href={item.href}
            className="group flex h-full gap-3 rounded-lg border border-border bg-surface-raised p-4 shadow-xs transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-sm"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent-subtle text-accent-text">
              <CardIcon icon={item.icon} />
            </span>
            <span className="min-w-0">
              <span className="block font-medium text-fg group-hover:text-accent-text">
                {item.title}
              </span>
              <span className="mt-0.5 block text-sm text-fg-muted">{item.description}</span>
              {item.meta === undefined ? null : (
                <span className="mt-2 block text-xs font-medium text-fg-subtle">{item.meta}</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Compact pill links (popular sizes, exams). */
export function ChipList({
  items,
}: {
  readonly items: readonly {
    readonly key: string;
    readonly href: string;
    readonly label: string;
  }[];
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item.key}>
          <Link
            href={item.href}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface-raised px-4 text-sm font-medium text-fg transition-colors hover:border-accent hover:text-accent-text"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export interface FaqItem extends Faq {
  /** The language of a question shown in another language than the page's (WCAG 3.1.2). */
  readonly lang?: string;
}

/** Questions as native disclosure widgets: keyboard accessible and readable without JS. */
export function FaqList({ faqs }: { readonly faqs: readonly FaqItem[] }) {
  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-surface-raised">
      {faqs.map((faq) => (
        <details key={faq.question} lang={faq.lang} className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
            <span>{faq.question}</span>
            <ChevronRight
              aria-hidden="true"
              className="size-5 shrink-0 text-fg-subtle transition-transform group-open:rotate-90"
            />
          </summary>
          <p className="px-4 pb-4 text-fg-muted">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
