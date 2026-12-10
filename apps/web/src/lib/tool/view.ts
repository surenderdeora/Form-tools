/**
 * What a workspace shows of its files (ADR-0064): each tool turns its engine output into an
 * `ItemView`, and the shared result card, batch list and status line read only that. Most tools
 * make new files; the image size checker reports on the files themselves (ADR-0065).
 */
import { bytesToKb } from '@formtools/shared/units';
import type { QueueItem } from './queue';
import type { WorkspaceText } from './text';
import { verdictLine, type VerdictPart } from './verdict';

export interface OutputFile {
  readonly blob: Blob;
  readonly name: string;
}

/** A link to the tool that fixes what a check found, with the words of its button. */
export interface FixLink {
  readonly label: string;
  readonly href: string;
}

/** What a tool gives back: new files to download, or a report on the files people added. */
export type WorkspaceOutput = 'files' | 'report';

/** What the workspace shows of a finished item. */
export interface ItemView {
  /** Files to download, the main one first; none when the tool only checks files. */
  readonly files: readonly OutputFile[];
  /** A picture of the result to show beside the original, or null. */
  readonly preview: Blob | null;
  readonly facts: readonly string[];
  readonly verdict: readonly VerdictPart[];
  readonly notices: readonly string[];
  /** The tool that fixes what failed, when the tool checks files. */
  readonly fix?: FixLink;
}

export type ViewOf<O> = (output: O, text: WorkspaceText) => ItemView;

/** The size facts every result shows: KB as computers show it and the exact bytes. */
export function sizeFacts(text: WorkspaceText, bytes: number): string[] {
  return [
    text.format(text.messages.result.kb, { kb: text.number(bytesToKb(bytes)) }),
    text.format(text.messages.result.bytes, { bytes: text.number(bytes) }),
  ];
}

/** What the status line tells screen readers: work in progress, what is ready, what failed. */
export function statusText<O>(
  text: WorkspaceText,
  items: readonly QueueItem<O>[],
  view: ViewOf<O>,
  ready: boolean,
  output: WorkspaceOutput = 'files',
): string {
  const { result, queue } = text.messages;
  const copy =
    output === 'report'
      ? { one: result.checked, done: queue.checkedCount, failed: queue.checkFailedCount }
      : { one: result.ready, done: queue.readyCount, failed: queue.failedCount };
  if (items.some((item) => item.status === 'processing')) return queue.processing;
  // As the line above the files says: results stay out of date until the settings are fixed.
  if (!ready && items.length > 0) return text.messages.problems.summary;
  const [only] = items;
  if (items.length === 1 && only !== undefined) {
    if (only.status === 'done' && only.output !== null) {
      return text
        .format(copy.one, {
          name: only.file.name,
          verdict: verdictLine(text, view(only.output, text).verdict),
        })
        .trim();
    }
    return only.status === 'failed' && only.error !== null ? text.error(only.error) : '';
  }
  const done = items.filter((item) => item.status === 'done').length;
  const failed = items.filter((item) => item.status === 'failed').length;
  return [
    done > 0 ? text.format(copy.done, { count: done }) : '',
    failed > 0 ? text.format(copy.failed, { count: failed }) : '',
  ]
    .filter((part) => part !== '')
    .join(' ');
}
