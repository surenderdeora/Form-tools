import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Container } from '@formtools/ui/components/container';
import { HubIcon, ToolIcon } from '@formtools/ui/components/tool-icon';
import { cx } from '@formtools/ui/cx';
import type { HubLink } from '@/lib/catalog';

/** Desktop mega-menu panel: every tool, grouped by category hub. */
export function ToolsMegaPanel({ hubs }: { readonly hubs: readonly HubLink[] }) {
  return (
    <Container className="grid grid-cols-4 gap-x-6 gap-y-8 py-6">
      {hubs.map((hub) => {
        const wide = hub.tools.length > 6;
        return (
          <div key={hub.hub} className={wide ? 'col-span-2' : undefined}>
            <Link
              href={hub.href}
              className="group inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold text-fg hover:text-accent-text"
            >
              <HubIcon hub={hub.hub} className="size-4 text-fg-subtle" />
              {hub.name}
              <ArrowRight
                aria-hidden="true"
                className="size-4 opacity-0 transition-opacity group-hover:opacity-100"
              />
            </Link>
            <ul className={cx('mt-1', wide ? 'grid grid-cols-2 gap-x-4' : undefined)}>
              {hub.tools.map((tool) => (
                <li key={tool.slug}>
                  <Link
                    href={tool.href}
                    className="flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg"
                  >
                    <ToolIcon name={tool.icon} className="size-4 shrink-0 text-accent-text" />
                    {tool.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Container>
  );
}

/** Bottom-sheet navigation for phones and tablets: categories, then language and theme. */
export function MobileNavContent({
  label,
  hubs,
  settings,
}: {
  readonly label: string;
  readonly hubs: readonly HubLink[];
  /** Language and theme controls (hidden from the header on small screens). */
  readonly settings: ReactNode;
}) {
  return (
    <nav aria-label={label}>
      <ul>
        {hubs.map((hub) => (
          <li key={hub.hub}>
            <Link
              href={hub.href}
              className="flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-surface-sunken"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-subtle text-accent-text">
                <HubIcon hub={hub.hub} className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-fg">{hub.name}</span>
                <span className="block text-sm text-fg-muted">{hub.summary}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between border-t border-border px-1 pt-2">
        {settings}
      </div>
    </nav>
  );
}
