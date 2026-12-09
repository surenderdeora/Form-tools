'use client';

/** The texts of a tool workspace for its client components (lib/tool/text.ts, ADR-0064). */
import { createContext, use, useMemo, type ReactNode } from 'react';
import { createWorkspaceText, type WorkspaceText, type WorkspaceTextValue } from '@/lib/tool/text';

const TextContext = createContext<WorkspaceText | null>(null);

export function WorkspaceTextProvider({
  value,
  children,
}: {
  readonly value: WorkspaceTextValue;
  readonly children: ReactNode;
}) {
  const text = useMemo(() => createWorkspaceText(value), [value]);
  return <TextContext value={text}>{children}</TextContext>;
}

export function useWorkspaceText(): WorkspaceText {
  const text = use(TextContext);
  if (text === null) throw new Error('useWorkspaceText needs a WorkspaceTextProvider');
  return text;
}
