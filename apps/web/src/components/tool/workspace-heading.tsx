'use client';

/**
 * Headings inside a tool workspace. On a tool page they are h2s under the page's h1. A tool
 * embedded in a page that holds several (an exam's page, ADR-0071) sits under that page's h2 for
 * the file it makes, so its headings become h3s and the outline stays in order.
 */
import { createContext, use, type ReactNode } from 'react';

const LevelContext = createContext<2 | 3>(2);

/** Makes the workspace headings inside h3s. */
export function NestedWorkspaceHeadings({ children }: { readonly children: ReactNode }) {
  return <LevelContext value={3}>{children}</LevelContext>;
}

export function WorkspaceHeading({
  id,
  className,
  children,
}: {
  readonly id: string;
  readonly className: string;
  readonly children: ReactNode;
}) {
  const Heading = use(LevelContext) === 3 ? 'h3' : 'h2';
  return (
    <Heading id={id} className={className}>
      {children}
    </Heading>
  );
}
