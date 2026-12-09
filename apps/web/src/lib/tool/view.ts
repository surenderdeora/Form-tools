/**
 * What a workspace shows of its files (ADR-0064): each tool turns its engine output into an
 * `ItemView`, and the shared result card, batch list and status line read only that.
 */
import { bytesToKb } from '@formtools/shared/units';
import type { QueueItem } from './queue';
import type { WorkspaceText } from './text';
import { verdictLine, type VerdictPart } from './verdict';

export interface OutputFile {
  readonly blob: Blob;
  readonly name: string;
}

/** What the workspace shows of a finished item. */
export interface ItemView {
  /** Files to download, the main one first. */
  readonly files: readonly [OutputFile, ...OutputFile[]];
  /** A picture of the result to show beside the original, or null. */
  readonly preview: Blob | null;
  readonly facts: readonly string[];
  readonly verdict: readonly VerdictPart[];
  readonly notices: readonly string[];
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
): string {
  if (items.some((item) => item.status === 'processing')) return text.messages.queue.processing;
  if (!ready && items.some((item) => item.status === 'waiting')) {
    return text.messages.problems.summary;
  }
  const [only] = items;
  if (items.length === 1 && only !== undefined) {
    if (only.status === 'done' && only.output !== null) {
      return text
        .format(text.messages.result.ready, {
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
    done > 0 ? text.format(text.messages.queue.readyCount, { count: done }) : '',
    failed > 0 ? text.format(text.messages.queue.failedCount, { count: failed }) : '',
  ]
    .filter((part) => part !== '')
    .join(' ');
}
