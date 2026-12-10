'use client';

/**
 * The workspace of tools that make one file from several (merge PDF, JPG to PDF; ADR-0068): the
 * dropzone, the files in the order they go in, with buttons to move and remove them, and the one
 * result, made again whenever the files, their order or the settings change. As in the queue's
 * result card (ADR-0066, ADR-0067), the card holds its layout while a result is made, and the
 * last one stays, greyed and without its download, until the new one replaces it.
 */
import { FileCheck, FileText, Trash2 } from 'lucide-react';
import { useCallback, useId, type ReactNode } from 'react';
import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { TaskName } from '@formtools/tool-engine/worker/protocol';
import { Button } from '@formtools/ui/components/button';
import { showToast } from '@/lib/toast';
import type { CombineState, CombineStore } from '@/lib/tool/combine-store';
import { combineStatusText, kbFact, type ViewOf } from '@/lib/tool/view';
import { Dropzone, type DropzoneInput } from './dropzone';
import type { EngineHandle } from './hooks';
import {
  DownloadLink,
  Facts,
  Notices,
  PendingDownload,
  Progress,
  VerdictLine,
} from './result-parts';
import {
  CancelButton,
  CopyLinkButton,
  DetailsPlaceholder,
  FailureLine,
  FileActions,
  ProblemSummary,
  progressLabel,
  Thumbnail,
} from './shell-parts';
import { useWorkspaceText } from './workspace-text';

export interface CombineWorkspaceProps<O> {
  readonly input: Extract<DropzoneInput, 'images' | 'pdfs'>;
  /** Largest file accepted. */
  readonly maxBytes: number;
  readonly store: CombineStore<O>;
  readonly state: CombineState<O>;
  readonly view: ViewOf<O>;
  readonly engine: EngineHandle;
  /** The engine task, loaded as soon as someone reaches for the dropzone. */
  readonly task: TaskName;
  /** How many files make a result. */
  readonly minFiles: number;
  /** False while a setting has a problem: the result waits until it is fixed. */
  readonly ready: boolean;
  /**
   * The key of a result for the files and the settings as typed (null while a setting has a
   * problem): a result with another key is out of date.
   */
  readonly liveKey: string | null;
  /** The settings panel, or null for a tool without settings. */
  readonly settings: ReactNode;
  /** Said while there are files but too few to make a result. */
  readonly needMore: string | null;
}

export function CombineWorkspace<O>({
  input,
  maxBytes,
  store,
  state,
  view,
  engine,
  task,
  minFiles,
  ready,
  liveKey,
  settings,
  needMore,
}: CombineWorkspaceProps<O>) {
  const text = useWorkspaceText();
  const settingsId = useId();
  const { files } = state;
  const hasSettings = settings !== null;

  const onFiles = useCallback(
    (added: readonly File[]): void => {
      const left = store.add(added, TOOL_QUEUE_MAX_FILES);
      if (left > 0) {
        showToast(
          text.format(text.messages.queue.limit, { max: TOOL_QUEUE_MAX_FILES, count: left }),
          'warning',
        );
      }
    },
    [store, text],
  );

  return (
    <div
      className={
        hasSettings
          ? 'grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start'
          : 'space-y-4'
      }
    >
      <div className="min-w-0 space-y-4">
        <Dropzone
          input={input}
          maxBytes={maxBytes}
          onFiles={onFiles}
          onIntent={() => {
            engine.prepare(task);
          }}
          compact={files.length > 0}
        />
        {files.length > 0 && !ready ? <ProblemSummary /> : null}
        {files.length > 0 ? (
          <FileOrder store={store} state={state} pictures={input === 'images'} />
        ) : null}
        {files.length >= minFiles ? (
          <CombineResult
            store={store}
            state={state}
            view={view}
            liveKey={liveKey}
            copyLink={hasSettings}
          />
        ) : files.length > 0 && needMore !== null ? (
          <p className="text-sm text-fg-muted">{needMore}</p>
        ) : null}
      </div>
      {hasSettings ? (
        <section
          aria-labelledby={settingsId}
          className="rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5 lg:sticky lg:top-20"
        >
          <h2 id={settingsId} className="text-base font-semibold">
            {text.messages.settings.title}
          </h2>
          <div className="mt-4 space-y-5">{settings}</div>
        </section>
      ) : null}
      <p role="status" className="sr-only">
        {combineStatusText(text, state, view, ready, minFiles)}
      </p>
    </div>
  );
}

/** The files in the order they go into the result, each with its place and size. */
function FileOrder<O>({
  store,
  state,
  pictures,
}: {
  readonly store: CombineStore<O>;
  readonly state: CombineState<O>;
  /** The files are photos, shown small; documents get an icon. */
  readonly pictures: boolean;
}) {
  const text = useWorkspaceText();
  const titleId = useId();
  const copy = text.messages.queue;
  const { files } = state;
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-base font-semibold">
          {copy.title}{' '}
          <span className="font-normal text-fg-muted">
            ({text.format(copy.count, { count: files.length })})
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
      {files.length > 1 ? (
        <p className="mt-1 text-sm text-fg-muted">{text.messages.combine.order}</p>
      ) : null}
      <ol className="mt-3 divide-y divide-border">
        {files.map((entry, index) => (
          <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="w-6 text-right text-sm font-medium text-fg-muted tabular-nums">
              {index + 1}
            </span>
            <Thumbnail blob={entry.file} picture={pictures} className="size-11" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{entry.file.name}</p>
              <p className="text-xs text-fg-muted tabular-nums">{kbFact(text, entry.file.size)}</p>
            </div>
            <div className="flex items-center gap-1">
              <FileActions
                name={entry.file.name}
                first={index === 0}
                last={index === files.length - 1}
                onMove={(offset) => {
                  store.move(entry.id, offset);
                }}
                onRemove={() => {
                  store.remove(entry.id);
                }}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The one result: its state (progress, failure or the file made), then its facts, verdict,
 * notices and download. The state box keeps one height, so nothing below it jumps.
 */
function CombineResult<O>({
  store,
  state,
  view,
  liveKey,
  copyLink,
}: {
  readonly store: CombineStore<O>;
  readonly state: CombineState<O>;
  readonly view: ViewOf<O>;
  readonly liveKey: string | null;
  readonly copyLink: boolean;
}) {
  const text = useWorkspaceText();
  const titleId = useId();
  const { status, output, error, progress, key } = state;
  const shown = output === null ? null : view(output, text);
  const [main] = shown?.files ?? [];
  const busy = status === 'processing' || status === 'waiting';
  // The last result, made for files or settings that have changed since.
  const stale = shown !== null && (busy || key !== liveKey);
  // Settings with a problem are not processed: the problem shows, not progress.
  const working = busy && liveKey !== null;
  const download = text.messages.actions.download;
  const Icon = status === 'done' && !stale ? FileCheck : FileText;

  return (
    <section
      aria-labelledby={titleId}
      className="animate-fade-in rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <h2 id={titleId} className="text-base font-semibold">
        {text.messages.result.title}
      </h2>
      <div className="mt-4 flex min-h-28 items-center gap-3 rounded-md border border-border bg-surface-sunken p-3">
        <Icon
          aria-hidden="true"
          className={
            status === 'done' && !stale
              ? 'size-8 shrink-0 text-success'
              : 'size-8 shrink-0 text-fg-subtle'
          }
        />
        <div className="min-w-0 flex-1 space-y-3">
          {status === 'failed' && error !== null ? (
            <FailureLine
              error={error}
              onRetry={() => {
                store.retry();
              }}
            />
          ) : working ? (
            <>
              <Progress value={progress} label={progressLabel(text, progress)} />
              {status === 'processing' ? (
                <CancelButton
                  onCancel={() => {
                    store.cancel();
                  }}
                />
              ) : null}
            </>
          ) : main === undefined ? null : (
            <p className="truncate text-sm font-medium">{main.name}</p>
          )}
        </div>
      </div>
      {shown === null ? (
        working ? (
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
        {main === undefined ? (
          working ? (
            <PendingDownload label={download} />
          ) : null
        ) : (
          <DownloadLink blob={main.blob} name={main.name} label={download} disabled={stale} />
        )}
        {copyLink ? <CopyLinkButton /> : null}
      </div>
    </section>
  );
}
