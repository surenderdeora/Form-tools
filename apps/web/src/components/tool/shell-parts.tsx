'use client';

/**
 * Parts that the tool workspaces share (ADR-0064, ADR-0068): the queue of files that each give a
 * result, and the files that together give one. Failure and cancel controls take callbacks, so
 * either store drives them.
 */
import {
  ArrowDown,
  ArrowUp,
  CircleAlert,
  FileText,
  Link2,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import type { AppError } from '@formtools/shared/errors';
import { Button } from '@formtools/ui/components/button';
import { Skeleton } from '@formtools/ui/components/skeleton';
import { cx } from '@formtools/ui/cx';
import { showToast } from '@/lib/toast';
import { objectUrl } from '@/lib/tool/object-urls';
import type { WorkspaceText } from '@/lib/tool/text';
import type { OutputFile } from '@/lib/tool/view';
import { DownloadLink, Facts } from './result-parts';
import { useWorkspaceText } from './workspace-text';

export function progressLabel(text: WorkspaceText, progress: number | null): string {
  return progress === null
    ? text.messages.queue.processing
    : text.format(text.messages.queue.progress, { percent: Math.round(progress * 100) });
}

/** The line above the files while a setting has a problem: nothing is processed until it is fixed. */
export function ProblemSummary() {
  const text = useWorkspaceText();
  return (
    <p className="flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm font-medium text-warning">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {text.messages.problems.summary}
    </p>
  );
}

/** Keeps the place of the facts and the verdict until the first result arrives. */
export function DetailsPlaceholder() {
  return (
    <div aria-hidden="true" className="mt-4 space-y-3">
      <div className="flex gap-1.5">
        <Skeleton className="h-6 w-16 rounded-sm" />
        <Skeleton className="h-6 w-24 rounded-sm" />
        <Skeleton className="h-6 w-20 rounded-sm" />
      </div>
      <Skeleton className="h-9" />
    </div>
  );
}

/** What went wrong and how to fix it, with "Try again" when trying again can help. */
export function FailureLine({
  error,
  onRetry,
  className,
}: {
  readonly error: AppError;
  readonly onRetry: () => void;
  readonly className?: string;
}) {
  const text = useWorkspaceText();
  return (
    <div className={cx('space-y-2', className)}>
      <p className="flex items-start gap-2 text-sm font-medium text-danger">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>{text.error(error)}</span>
      </p>
      {error.retryable ? (
        <Button variant="secondary" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          {text.messages.queue.retry}
        </Button>
      ) : null}
    </div>
  );
}

export function CancelButton({ onCancel }: { readonly onCancel: () => void }) {
  const text = useWorkspaceText();
  return (
    <Button variant="secondary" onClick={onCancel}>
      <Square aria-hidden="true" />
      {text.messages.queue.cancel}
    </Button>
  );
}

/** Copies the address, which holds the settings, so the same settings open elsewhere. */
async function copySettingsLink(text: WorkspaceText): Promise<void> {
  try {
    await navigator.clipboard.writeText(window.location.href);
    showToast(text.messages.actions.linkCopied, 'success');
  } catch {
    // No clipboard outside secure pages, or the browser refused.
    showToast(text.errors.CLIPBOARD_UNAVAILABLE, 'warning');
  }
}

export function CopyLinkButton() {
  const text = useWorkspaceText();
  return (
    <Button
      variant="ghost"
      onClick={() => {
        void copySettingsLink(text);
      }}
    >
      <Link2 aria-hidden="true" />
      {text.messages.actions.copyLink}
    </Button>
  );
}

/** A small square picture of a file, or a document icon when it is not a picture. */
export function Thumbnail({
  blob,
  picture = true,
  className,
}: {
  readonly blob: Blob;
  readonly picture?: boolean;
  readonly className?: string;
}) {
  const [broken, setBroken] = useState<Blob | null>(null);
  return (
    <div
      className={cx(
        'relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-sunken',
        className,
      )}
    >
      {!picture || broken === blob ? (
        <FileText aria-hidden="true" className="size-6 text-fg-subtle" />
      ) : (
        <Image
          src={objectUrl(blob)}
          alt=""
          fill
          unoptimized
          sizes="3.5rem"
          onError={() => {
            setBroken(blob);
          }}
          className="object-cover"
        />
      )}
    </div>
  );
}

/** Looks unavailable while `aria-disabled`, as a disabled button does. */
const UNAVAILABLE =
  'aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent';

/**
 * Moves a file one place up or down, and removes it. At either end of the list the move button
 * stays focusable but unavailable (`aria-disabled`): a disabled button would drop the keyboard
 * focus of someone who has just moved a file there.
 */
export function FileActions({
  name,
  first,
  last,
  onMove,
  onRemove,
}: {
  readonly name: string;
  readonly first: boolean;
  readonly last: boolean;
  readonly onMove: (offset: -1 | 1) => void;
  readonly onRemove: () => void;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.queue;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-disabled={first ? true : undefined}
        className={UNAVAILABLE}
        aria-label={text.format(copy.moveUp, { name })}
        onClick={() => {
          if (!first) onMove(-1);
        }}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-disabled={last ? true : undefined}
        className={UNAVAILABLE}
        aria-label={text.format(copy.moveDown, { name })}
        onClick={() => {
          if (!last) onMove(1);
        }}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={text.format(copy.remove, { name })}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </>
  );
}

/** How many files of a long result show before "Show all". */
const FIRST_FILES = 8;

/**
 * The files of a result that has several, such as the pages of a PDF turned into pictures or
 * the parts of a split PDF (ADR-0068): each with its label, facts and own download. A long list
 * shows its first files and a button for the rest, so the settings below stay within reach.
 */
export function OutputList({
  files,
  stale,
}: {
  readonly files: readonly OutputFile[];
  /** Made with settings that have changed since: the downloads are off. */
  readonly stale: boolean;
}) {
  const text = useWorkspaceText();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? files : files.slice(0, FIRST_FILES);
  return (
    <div>
      <ol className="divide-y divide-border rounded-md border border-border">
        {shown.map((file) => (
          <li key={file.name} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <Thumbnail blob={file.blob} picture={file.picture === true} className="size-11" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm font-medium">{file.label ?? file.name}</p>
              {file.facts === undefined ? null : <Facts items={file.facts} stale={stale} />}
            </div>
            <DownloadLink
              blob={file.blob}
              name={file.name}
              label={text.messages.actions.download}
              primary={false}
              disabled={stale}
            />
          </li>
        ))}
      </ol>
      {shown.length < files.length ? (
        <Button
          variant="ghost"
          className="mt-2"
          onClick={() => {
            setExpanded(true);
          }}
        >
          {text.format(text.messages.result.showAll, { count: files.length })}
        </Button>
      ) : null}
    </div>
  );
}
