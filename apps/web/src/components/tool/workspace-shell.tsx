'use client';

/**
 * The shared tool workspace (AGENTS.md §6, ADR-0064). Phones get the dropzone, the result and
 * then the settings, so a result shows right below the file someone chose; wide screens put the
 * settings beside the files. One file gets a result card with previews, a batch gets a list and
 * a ZIP of everything, and a status line tells screen readers when files are ready. A tool that
 * checks files (ADR-0065) gets a report card instead: the file beside its facts, the verdict and
 * a link to the tool that fixes what failed.
 */
import {
  ArrowDown,
  ArrowUp,
  CircleAlert,
  FileArchive,
  FileCheck,
  FileText,
  Link2,
  RotateCcw,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { TaskName } from '@formtools/tool-engine/worker/protocol';
import { Button, buttonClassName } from '@formtools/ui/components/button';
import { Skeleton } from '@formtools/ui/components/skeleton';
import { cx } from '@formtools/ui/cx';
import { showToast } from '@/lib/toast';
import { blobOf, ZIP_MIME, zipFileName } from '@/lib/tool/files';
import { BlobSlot, objectUrl } from '@/lib/tool/object-urls';
import type { QueueItem } from '@/lib/tool/queue';
import type { QueueStore } from '@/lib/tool/queue-store';
import {
  statusText,
  type FixLink,
  type OutputFile,
  type ViewOf,
  type WorkspaceOutput,
} from '@/lib/tool/view';
import { ACCEPT, Dropzone, type DropzoneInput } from './dropzone';
import type { EngineHandle } from './hooks';
import {
  DownloadLink,
  Facts,
  Notices,
  PendingDownload,
  Preview,
  Progress,
  VerdictLine,
} from './result-parts';
import type { WorkspaceText } from '@/lib/tool/text';
import { useWorkspaceText } from './workspace-text';

export interface ToolWorkspaceProps<O> {
  /** Tool slug, which names downloads. */
  readonly tool: string;
  readonly input: DropzoneInput;
  readonly batch: boolean;
  readonly maxBytes: number;
  readonly store: QueueStore<O>;
  readonly items: readonly QueueItem<O>[];
  readonly view: ViewOf<O>;
  readonly engine: EngineHandle;
  /** The engine task, loaded as soon as someone reaches for the dropzone. */
  readonly task: TaskName;
  /** False while a setting has a problem: files wait until it is fixed. */
  readonly ready: boolean;
  /**
   * The settings on the page as typed, as the queue's key (null while they have a problem). A
   * result made with other settings is out of date from the first keystroke: it stays, dimmed
   * and without its downloads, until the new one replaces it, so what people download always
   * matches what the page shows.
   */
  readonly liveKey: string | null;
  readonly settings: ReactNode;
  /** Shown above the result once a file is added, such as the crop tool's box on the photo. */
  readonly editor?: ReactNode;
  /** New files to download (the default), or a report on the files people added. */
  readonly produces?: WorkspaceOutput;
}

export function ToolWorkspace<O>({
  tool,
  input,
  batch,
  maxBytes,
  store,
  items,
  view,
  engine,
  task,
  ready,
  liveKey,
  settings,
  editor = null,
  produces = 'files',
}: ToolWorkspaceProps<O>) {
  const text = useWorkspaceText();
  const settingsId = useId();
  const limit = batch ? TOOL_QUEUE_MAX_FILES : 1;

  const addFiles = useCallback(
    (files: readonly File[], replace: boolean): void => {
      // A single-file tool takes the first file of a drop or a paste.
      const offered = batch ? files : files.slice(0, 1);
      const left = store.add(offered, { replace: replace || !batch, limit });
      if (left > 0) {
        showToast(text.format(text.messages.queue.limit, { max: limit, count: left }), 'warning');
      }
    },
    [batch, limit, store, text],
  );
  const onFiles = useCallback(
    (files: readonly File[]): void => {
      addFiles(files, false);
    },
    [addFiles],
  );
  const onReplace = useCallback(
    (files: readonly File[]): void => {
      addFiles(files, true);
    },
    [addFiles],
  );

  const [first] = items;
  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        <Dropzone
          input={input}
          maxBytes={maxBytes}
          onFiles={onFiles}
          onIntent={() => {
            engine.prepare(task);
          }}
          compact={items.length > 0}
        />
        {items.length > 0 && !ready ? (
          <p className="flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm font-medium text-warning">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {text.messages.problems.summary}
          </p>
        ) : null}
        {items.length > 0 ? editor : null}
        {first === undefined ? null : items.length > 1 ? (
          <BatchList
            tool={tool}
            items={items}
            store={store}
            view={view}
            engine={engine}
            liveKey={liveKey}
          />
        ) : produces === 'report' ? (
          <ReportCard
            item={first}
            store={store}
            view={view}
            liveKey={liveKey}
            replace={
              <ProcessAnother
                input={input}
                batch={batch}
                onFiles={onReplace}
                label={text.messages.actions.checkAnother}
              />
            }
          />
        ) : (
          <ResultCard
            tool={tool}
            item={first}
            store={store}
            view={view}
            engine={engine}
            liveKey={liveKey}
            replace={
              <ProcessAnother
                input={input}
                batch={batch}
                onFiles={onReplace}
                label={text.messages.actions.processAnother}
              />
            }
          />
        )}
      </div>
      <section
        aria-labelledby={settingsId}
        className="rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5 lg:sticky lg:top-20"
      >
        <h2 id={settingsId} className="text-base font-semibold">
          {produces === 'report' ? text.messages.settings.checkTitle : text.messages.settings.title}
        </h2>
        <div className="mt-4 space-y-5">{settings}</div>
      </section>
      <p role="status" className="sr-only">
        {statusText(text, items, view, ready, produces)}
      </p>
    </div>
  );
}

function progressLabel(text: WorkspaceText, progress: number | null): string {
  return progress === null
    ? text.messages.queue.processing
    : text.format(text.messages.queue.progress, { percent: Math.round(progress * 100) });
}

/** Keeps the place of the facts and the verdict until the first result arrives. */
function DetailsPlaceholder() {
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

/**
 * The card of a single file: before and after, the facts, the verdict and the downloads. Its
 * layout holds still while the file is processed (ADR-0066): until the first result, the facts,
 * the verdict and the download button keep their place; once the settings change, the last
 * result stays, dimmed and with its downloads off, until the new one replaces it (ADR-0067). On
 * phones the settings sit below this card, so nothing there moves while people use them.
 */
function ResultCard<O>({
  tool,
  item,
  store,
  view,
  engine,
  liveKey,
  replace,
}: {
  readonly tool: string;
  readonly item: QueueItem<O>;
  readonly store: QueueStore<O>;
  readonly view: ViewOf<O>;
  readonly engine: EngineHandle;
  readonly liveKey: string | null;
  readonly replace: ReactNode;
}) {
  const text = useWorkspaceText();
  const titleId = useId();
  const copy = text.messages.result;
  const shown = item.output === null ? null : view(item.output, text);
  const preview = shown === null ? null : shown.preview;
  const busy = item.status === 'processing' || item.status === 'waiting';
  // The last result, made with settings that have changed since (a failure clears it).
  const stale = shown !== null && (busy || item.key !== liveKey);
  // Settings with a problem are not processed: the problem shows, not progress.
  const working = busy || liveKey !== null;
  const download = text.messages.actions.download;

  return (
    <section
      aria-labelledby={titleId}
      className="animate-fade-in rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={titleId} className="text-base font-semibold">
          {copy.title}
        </h2>
        <p className="min-w-0 truncate text-sm text-fg-muted">{item.file.name}</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Preview blob={item.file} alt={copy.originalAlt} label={copy.original} />
        {preview === null ? (
          <OutcomeBox item={item} store={store} />
        ) : (
          <div className="relative min-w-0">
            <Preview blob={preview} alt={copy.outputAlt} label={copy.output} dimmed={stale} />
            {stale && working ? (
              // Over the last result's picture, so the card keeps its height.
              <div className="absolute inset-x-0 top-0 flex aspect-4/3 flex-col justify-center p-2">
                <div className="space-y-3 rounded-md border border-border bg-surface-raised p-3 shadow-xs">
                  <Progress value={item.progress} label={progressLabel(text, item.progress)} />
                  {item.status === 'processing' ? <CancelButton item={item} store={store} /> : null}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
      {shown === null ? (
        busy ? (
          <DetailsPlaceholder />
        ) : null
      ) : (
        <div className="mt-4 space-y-3">
          <Facts items={shown.facts} stale={stale} />
          <VerdictLine parts={shown.verdict} stale={stale} />
          <Notices items={shown.notices} />
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {shown === null ? (
          busy ? (
            <PendingDownload label={download} />
          ) : null
        ) : (
          shown.files.map((file, index) => (
            <DownloadLink
              key={file.name}
              blob={file.blob}
              name={file.name}
              label={download}
              primary={index === 0}
              disabled={stale}
            />
          ))
        )}
        {shown !== null && shown.files.length > 1 ? (
          <ZipDownload
            tool={tool}
            files={shown.files}
            version={`${item.id}:${item.key ?? ''}`}
            engine={engine}
            disabled={stale}
          />
        ) : null}
        {replace}
        <CopyLinkButton />
      </div>
    </section>
  );
}

/**
 * The card of a checked file: the file beside the facts read from it, then the verdict, notices
 * and the tool that fixes what failed. Once the settings change, the last report stays dimmed
 * until the new check is done, so nothing jumps while people type.
 */
function ReportCard<O>({
  item,
  store,
  view,
  liveKey,
  replace,
}: {
  readonly item: QueueItem<O>;
  readonly store: QueueStore<O>;
  readonly view: ViewOf<O>;
  readonly liveKey: string | null;
  readonly replace: ReactNode;
}) {
  const text = useWorkspaceText();
  const titleId = useId();
  const copy = text.messages.result;
  const failed = item.status === 'failed';
  const shown = item.output === null || failed ? null : view(item.output, text);
  // Checked again, or a report on settings that have changed since.
  const outdated =
    item.status === 'processing' ||
    item.status === 'waiting' ||
    (shown !== null && item.key !== liveKey);

  return (
    <section
      aria-labelledby={titleId}
      className="animate-fade-in rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={titleId} className="text-base font-semibold">
          {copy.title}
        </h2>
        <p className="min-w-0 truncate text-sm text-fg-muted">{item.file.name}</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Preview blob={item.file} alt={copy.fileAlt} label={copy.file} />
        <div className="min-w-0 space-y-3">
          {failed ? (
            <FailureLine item={item} store={store} />
          ) : shown === null ? (
            <>
              <Progress value={item.progress} label={progressLabel(text, item.progress)} />
              {item.status === 'processing' ? <CancelButton item={item} store={store} /> : null}
            </>
          ) : (
            <Facts items={shown.facts} stale={outdated} />
          )}
        </div>
      </div>
      {shown === null ? null : (
        <div className="mt-4 space-y-3">
          <VerdictLine parts={shown.verdict} stale={outdated} />
          <Notices items={shown.notices} />
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {shown?.fix === undefined ? null : <FixButton fix={shown.fix} disabled={outdated} />}
        {replace}
        <CopyLinkButton />
      </div>
    </section>
  );
}

/**
 * Opens the tool that fixes what a check found, with the same requirements set. It is
 * `disabled`, keeping its place, while the report is out of date, as the link may no longer
 * match.
 */
function FixButton({
  fix,
  compact = false,
  disabled = false,
}: {
  readonly fix: FixLink;
  readonly compact?: boolean;
  readonly disabled?: boolean;
}) {
  const variant = compact ? 'secondary' : 'primary';
  if (disabled) {
    return (
      <Button variant={variant} disabled>
        <Wrench aria-hidden="true" />
        {fix.label}
      </Button>
    );
  }
  return (
    <Link href={fix.href} className={buttonClassName({ variant })}>
      <Wrench aria-hidden="true" />
      {fix.label}
    </Link>
  );
}

/** The right half of the card while there is no result picture: progress or what went wrong. */
function OutcomeBox<O>({
  item,
  store,
}: {
  readonly item: QueueItem<O>;
  readonly store: QueueStore<O>;
}) {
  const text = useWorkspaceText();
  return (
    <div className="min-w-0">
      <div className="flex aspect-4/3 flex-col justify-center gap-3 rounded-md border border-border bg-surface-sunken p-3">
        {item.status === 'failed' && item.error !== null ? (
          <FailureLine item={item} store={store} />
        ) : item.status === 'done' ? (
          <FileCheck aria-hidden="true" className="mx-auto size-8 text-success" />
        ) : (
          <>
            <Progress value={item.progress} label={progressLabel(text, item.progress)} />
            {item.status === 'processing' ? <CancelButton item={item} store={store} /> : null}
          </>
        )}
      </div>
      <p className="mt-1.5 text-xs font-medium text-fg-muted">{text.messages.result.output}</p>
    </div>
  );
}

function FailureLine<O>({
  item,
  store,
  className,
}: {
  readonly item: QueueItem<O>;
  readonly store: QueueStore<O>;
  readonly className?: string;
}) {
  const text = useWorkspaceText();
  if (item.error === null) return null;
  const retryable = item.error.retryable;
  return (
    <div className={cx('space-y-2', className)}>
      <p className="flex items-start gap-2 text-sm font-medium text-danger">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>{text.error(item.error)}</span>
      </p>
      {retryable ? (
        <Button
          variant="secondary"
          onClick={() => {
            store.retry(item.id);
          }}
        >
          <RotateCcw aria-hidden="true" />
          {text.messages.queue.retry}
        </Button>
      ) : null}
    </div>
  );
}

function CancelButton<O>({
  item,
  store,
}: {
  readonly item: QueueItem<O>;
  readonly store: QueueStore<O>;
}) {
  const text = useWorkspaceText();
  return (
    <Button
      variant="secondary"
      onClick={() => {
        store.cancel(item.id);
      }}
    >
      <Square aria-hidden="true" />
      {text.messages.queue.cancel}
    </Button>
  );
}

/** Opens the file picker; what is chosen replaces the files on the page. */
function ProcessAnother({
  input,
  batch,
  onFiles,
  label,
}: {
  readonly input: DropzoneInput;
  readonly batch: boolean;
  readonly onFiles: (files: readonly File[]) => void;
  readonly label: string;
}) {
  const pickerRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          pickerRef.current?.click();
        }}
      >
        <RotateCcw aria-hidden="true" />
        {label}
      </Button>
      <input
        ref={pickerRef}
        type="file"
        hidden
        tabIndex={-1}
        aria-label={label}
        accept={ACCEPT[input]}
        multiple={batch}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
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

function CopyLinkButton() {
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

type ZipState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'zipping'; readonly version: string }
  | {
      readonly kind: 'ready';
      readonly version: string;
      readonly blob: Blob;
      readonly name: string;
    };

/** Starts a download of `blob` the way a click on a download link would. */
function startDownload(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = objectUrl(blob);
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
}

/**
 * "Download all (ZIP)": packs the files in the worker and starts the download; the link stays
 * for browsers that did not start it, until the files change (`version`).
 */
function ZipDownload({
  tool,
  files,
  version,
  engine,
  disabled = false,
}: {
  readonly tool: string;
  readonly files: readonly OutputFile[];
  readonly version: string;
  readonly engine: EngineHandle;
  /** While new settings are applied, as the files no longer match. */
  readonly disabled?: boolean;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.actions;
  const [state, setState] = useState<ZipState>({ kind: 'idle' });
  const [slot] = useState(() => new BlobSlot());
  useEffect(
    () => () => {
      slot.release();
    },
    [slot],
  );

  const zip = async (): Promise<void> => {
    setState({ kind: 'zipping', version });
    try {
      // The bytes move to the worker, so each entry gets its own copy; the results stay intact.
      const entries = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          bytes: new Uint8Array(await file.blob.arrayBuffer()),
        })),
      );
      const client = await engine.get();
      const result = await client.run('zip', { entries });
      if (!result.ok) {
        setState({ kind: 'idle' });
        showToast(text.error(result.error), 'danger');
        return;
      }
      const blob = blobOf(result.value, ZIP_MIME);
      const name = zipFileName(tool, files.length);
      slot.hold(blob);
      setState({ kind: 'ready', version, blob, name });
      startDownload(blob, name);
    } catch {
      setState({ kind: 'idle' });
      showToast(text.errors.ZIP_FAILED, 'danger');
    }
  };

  const current = state.kind !== 'idle' && state.version === version ? state : null;
  return (
    <>
      <Button
        variant={current?.kind === 'ready' ? 'secondary' : 'primary'}
        disabled={disabled || current?.kind === 'zipping'}
        onClick={() => {
          void zip();
        }}
      >
        <FileArchive aria-hidden="true" />
        {current?.kind === 'zipping' ? copy.zipping : copy.downloadAll}
      </Button>
      {current?.kind === 'ready' ? (
        <p className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-sm text-fg-muted">
          <span>{copy.zipReady}</span>
          <a
            href={objectUrl(current.blob)}
            download={current.name}
            className="font-medium text-accent-text underline underline-offset-2"
          >
            {current.name}
          </a>
        </p>
      ) : null}
    </>
  );
}

/**
 * The files of a batch, each with its state and actions, and a ZIP of the files finished with
 * the settings on the page (ADR-0067).
 */
function BatchList<O>({
  tool,
  items,
  store,
  view,
  engine,
  liveKey,
}: {
  readonly tool: string;
  readonly items: readonly QueueItem<O>[];
  readonly store: QueueStore<O>;
  readonly view: ViewOf<O>;
  readonly engine: EngineHandle;
  readonly liveKey: string | null;
}) {
  const text = useWorkspaceText();
  const titleId = useId();
  const copy = text.messages.queue;
  const finished = items.flatMap((item) =>
    item.status === 'done' && item.output !== null && item.key === liveKey
      ? [{ item, shown: view(item.output, text) }]
      : [],
  );
  const files = finished.flatMap(({ shown }) => shown.files);
  const version = finished.map(({ item }) => `${item.id}:${item.key ?? ''}`).join('|');

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-base font-semibold">
          {copy.title}{' '}
          <span className="font-normal text-fg-muted">
            ({text.format(copy.count, { count: items.length })})
          </span>
        </h2>
        <Button
          variant="ghost"
          onClick={() => {
            store.clear();
          }}
        >
          <Trash2 aria-hidden="true" />
          {copy.clear}
        </Button>
      </div>
      <ol className="mt-3 divide-y divide-border">
        {items.map((item, index) => (
          <BatchRow
            key={item.id}
            item={item}
            store={store}
            view={view}
            liveKey={liveKey}
            first={index === 0}
            last={index === items.length - 1}
          />
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {files.length > 1 ? (
          <ZipDownload tool={tool} files={files} version={version} engine={engine} />
        ) : null}
        <CopyLinkButton />
      </div>
    </section>
  );
}

function BatchRow<O>({
  item,
  store,
  view,
  liveKey,
  first,
  last,
}: {
  readonly item: QueueItem<O>;
  readonly store: QueueStore<O>;
  readonly view: ViewOf<O>;
  readonly liveKey: string | null;
  readonly first: boolean;
  readonly last: boolean;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.queue;
  const name = item.file.name;
  const shown = item.output === null ? null : view(item.output, text);
  const done = item.status === 'done' && shown !== null;
  // Finished with settings that have changed since: it waits for its turn to be processed again.
  const outdated = done && item.key !== liveKey;
  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 py-3">
      <Thumbnail blob={shown?.preview ?? item.file} />
      <div className="min-w-0 space-y-1.5">
        <p className="truncate text-sm font-medium">{name}</p>
        {item.status === 'waiting' ? <p className="text-sm text-fg-muted">{copy.waiting}</p> : null}
        {item.status === 'processing' ? (
          <Progress value={item.progress} label={progressLabel(text, item.progress)} />
        ) : null}
        {item.status === 'failed' ? <FailureLine item={item} store={store} /> : null}
        {done ? (
          <div className="space-y-1.5">
            <Facts items={shown.facts} stale={outdated} />
            <VerdictLine parts={shown.verdict} stale={outdated} />
            <Notices items={shown.notices} />
          </div>
        ) : null}
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-1">
        {done
          ? shown.files.map((file, index) => (
              <DownloadLink
                key={file.name}
                blob={file.blob}
                name={file.name}
                label={text.messages.actions.download}
                primary={index === 0}
                disabled={outdated}
              />
            ))
          : null}
        {done && shown.fix !== undefined ? (
          <FixButton fix={shown.fix} compact disabled={outdated} />
        ) : null}
        {item.status === 'processing' ? <CancelButton item={item} store={store} /> : null}
        <Button
          variant="ghost"
          size="icon"
          disabled={first}
          aria-label={text.format(copy.moveUp, { name })}
          onClick={() => {
            store.move(item.id, -1);
          }}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          disabled={last}
          aria-label={text.format(copy.moveDown, { name })}
          onClick={() => {
            store.move(item.id, 1);
          }}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={text.format(copy.remove, { name })}
          onClick={() => {
            store.remove(item.id);
          }}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

/** A small square picture of a file, or a file icon when the browser cannot show it. */
function Thumbnail({ blob }: { readonly blob: Blob }) {
  const [broken, setBroken] = useState<Blob | null>(null);
  return (
    <div className="relative row-span-2 grid size-14 place-items-center overflow-hidden rounded-md border border-border bg-surface-sunken">
      {broken === blob ? (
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
