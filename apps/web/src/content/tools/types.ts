/**
 * Copy of the tool and size preset pages (AGENTS.md §8, ADR-0064): written per page and locale,
 * never generated, in the shape of `toolPageContentSchema` so admin overrides (P8) replace
 * fields one for one. The page shows it in the order people read it: the answer first, then the
 * tool, how to use it, why uploads fail, questions and sources. docs/CONTENT_GUIDE.md says how
 * to write it.
 */
import type { ToolPageContent } from '@formtools/shared/schemas/content';
import type { WorkspaceMessages } from '@/lib/tool/text';

export type { ToolPageContent };

/**
 * What the copy may quote: the labels of the workspace in the same locale, so the steps name the
 * controls exactly as people see them.
 */
export interface ToolContentContext {
  readonly settings: WorkspaceMessages['settings'];
  readonly calculator: WorkspaceMessages['calculator'];
  readonly presets: WorkspaceMessages['presets'];
}

export type ToolContent = (context: ToolContentContext) => ToolPageContent;

/** The copy of one locale, by page slug (a tool slug or a size preset slug). */
export type ToolContentTable = ReadonlyMap<string, ToolContent>;
