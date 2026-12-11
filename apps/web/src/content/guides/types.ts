/**
 * Evergreen guides (AGENTS.md §5, §8): written per guide and locale, never generated, in the
 * shape of `guideSchema`, so the admin's guide editor (P8) keeps the same fields. The text is
 * Markdown (`lib/markdown.ts`): the answer in the first paragraph, then `##` sections whose ids
 * are written after them and are the same in every locale. docs/CONTENT_GUIDE.md says how to
 * write one.
 */
import type { Guide } from '@formtools/shared/schemas/content';
import type { WorkspaceMessages } from '@/lib/tool/text';
import type { GuideSlug } from './catalog';

/** One guide in one locale; its slug is its key in the guide table. */
export type GuideContent = Omit<Guide, 'slug'>;

/** What a guide may quote: the workspace's labels in the same locale, exactly as people see them. */
export interface GuideContentContext {
  readonly settings: WorkspaceMessages['settings'];
}

export type GuideContentFactory = (context: GuideContentContext) => GuideContent;

/** The guides of one locale, by slug: every guide, so a missing translation is a type error. */
export type GuideTable = Readonly<Record<GuideSlug, GuideContentFactory>>;
