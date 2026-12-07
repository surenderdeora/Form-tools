'use client';

import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

export type HubMenuItem =
  | {
      readonly id: string;
      readonly label: string;
      /** Server-rendered panel of links, shown by a disclosure button. */
      readonly panel: ReactNode;
    }
  | {
      readonly id: string;
      readonly label: string;
      readonly href: string;
    };

const ITEM_CLASS =
  'inline-flex h-11 items-center gap-1 rounded-md px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg';

const itemId = (id: string) => `hub-menu-item-${id}`;
const buttonId = (id: string) => `hub-menu-button-${id}`;
const panelId = (id: string) => `hub-menu-panel-${id}`;

/**
 * Desktop navigation using the disclosure pattern (WAI-ARIA APG): menu items are buttons that
 * show a panel of links, or plain links. An open panel closes on Escape, on a pointer press or
 * focus outside its item, and when one of its links is followed (keyboard activation of a link
 * fires `click` too). The panels are in the HTML, so their links also work for crawlers.
 */
export function HubMenu({ items }: { readonly items: readonly HubMenuItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (openId === null) return undefined;
    const item = document.getElementById(itemId(openId));
    const inside = (target: EventTarget | null): target is Node =>
      target instanceof Node && item?.contains(target) === true;
    const close = () => {
      setOpenId(null);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!inside(event.target)) close();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!inside(event.target)) close();
    };
    const onClick = (event: MouseEvent) => {
      const { target } = event;
      if (inside(target) && target instanceof Element && target.closest('a') !== null) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      document.getElementById(buttonId(openId))?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openId]);

  return (
    <ul className="flex items-center gap-0.5">
      {items.map((item) => {
        if (!('panel' in item)) {
          return (
            <li key={item.id}>
              <Link href={item.href} className={ITEM_CLASS}>
                {item.label}
              </Link>
            </li>
          );
        }
        const expanded = openId === item.id;
        return (
          <li key={item.id} id={itemId(item.id)}>
            <button
              id={buttonId(item.id)}
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId(item.id)}
              onClick={() => {
                setOpenId(expanded ? null : item.id);
              }}
              className={`group ${ITEM_CLASS} aria-expanded:bg-surface-sunken aria-expanded:text-fg`}
            >
              {item.label}
              <ChevronDown
                aria-hidden="true"
                className="size-4 transition-transform group-aria-expanded:rotate-180"
              />
            </button>
            <div
              id={panelId(item.id)}
              hidden={!expanded}
              className="absolute inset-x-0 top-full z-50 animate-fade-in border-b border-border bg-surface-raised shadow-md"
            >
              {item.panel}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
