'use client';

/**
 * Pieces of a result card (AGENTS.md §6): previews, facts about the file, the machine-checked
 * verdict, notices, progress and the download link. A result made with settings that have
 * changed since is `stale` (ADR-0067): its picture is dimmed, and its text turns grey in colours
 * that still meet WCAG AA contrast, instead of being dimmed with it.
 */
import {
  CircleAlert,
  CircleCheck,
  Download,
  FileImage,
  FileText,
  History,
  Info,
} from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { Button, buttonClassName } from '@formtools/ui/components/button';
import { cx } from '@formtools/ui/cx';
import { objectUrl } from '@/lib/tool/object-urls';
import { verdictLine, type VerdictPart } from '@/lib/tool/verdict';
import { kbFact } from '@/lib/tool/view';
import { useWorkspaceText } from './workspace-text';

/** A preview that keeps its box when the browser cannot show the file (HEIC outside Safari). */
export function Preview({
  blob,
  alt,
  label,
  dimmed = false,
}: {
  readonly blob: Blob;
  readonly alt: string;
  readonly label: string;
  /** The picture of a stale result; the caption keeps its contrast. */
  readonly dimmed?: boolean;
}) {
  const text = useWorkspaceText();
  const [broken, setBroken] = useState<Blob | null>(null);
  return (
    <figure className="min-w-0">
      <div className="relative grid aspect-4/3 place-items-center overflow-hidden rounded-md border border-border bg-surface-sunken">
        {broken === blob ? (
          <p className="flex flex-col items-center gap-2 p-3 text-center text-xs text-fg-muted">
            <FileImage aria-hidden="true" className="size-6" />
            {text.messages.result.noPreview}
          </p>
        ) : (
          <Image
            src={objectUrl(blob)}
            alt={alt}
            fill
            unoptimized
            sizes="(min-width: 1024px) 20rem, 50vw"
            onError={() => {
              setBroken(blob);
            }}
            className={cx('object-contain transition-opacity', dimmed && 'opacity-40')}
          />
        )}
      </div>
      <figcaption className="mt-1.5 text-xs font-medium text-fg-muted">{label}</figcaption>
    </figure>
  );
}

/**
 * A document where a picture would be (ADR-0068): its icon and size in the box a preview takes,
 * so the card keeps the same layout for PDFs.
 */
export function DocumentTile({ file, label }: { readonly file: Blob; readonly label: string }) {
  const text = useWorkspaceText();
  return (
    <figure className="min-w-0">
      <div className="grid aspect-4/3 place-items-center rounded-md border border-border bg-surface-sunken">
        <p className="flex flex-col items-center gap-2 text-sm font-medium text-fg-muted tabular-nums">
          <FileText aria-hidden="true" className="size-8 text-fg-subtle" />
          {kbFact(text, file.size)}
        </p>
      </div>
      <figcaption className="mt-1.5 text-xs font-medium text-fg-muted">{label}</figcaption>
    </figure>
  );
}

export function Facts({
  items,
  stale = false,
}: {
  readonly items: readonly string[];
  readonly stale?: boolean;
}) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className={cx(
            'rounded-sm bg-surface-sunken px-2 py-1 text-xs font-medium tabular-nums transition-colors',
            stale ? 'text-fg-subtle' : 'text-fg',
          )}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * "Meets …" in green or "Doesn't meet …" in amber; grey for a stale result, whose verdict belongs
 * to settings that have changed since.
 */
export function VerdictLine({
  parts,
  stale = false,
}: {
  readonly parts: readonly VerdictPart[];
  readonly stale?: boolean;
}) {
  const text = useWorkspaceText();
  if (parts.length === 0) return null;
  const ok = parts.every((part) => part.ok);
  const Icon = stale ? History : ok ? CircleCheck : CircleAlert;
  return (
    <p
      className={cx(
        'flex items-start gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
        stale
          ? 'bg-surface-sunken text-fg-muted'
          : ok
            ? 'bg-success-subtle text-success'
            : 'bg-warning-subtle text-warning',
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{verdictLine(text, parts)}</span>
    </p>
  );
}

export function Notices({ items }: { readonly items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-sm text-fg-muted">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-text" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** A bar for tasks that report steps; a sliding one for those that do not. */
export function Progress({
  value,
  label,
}: {
  readonly value: number | null;
  readonly label: string;
}) {
  return (
    <div>
      <p className="text-sm text-fg-muted">{label}</p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(value * 100)}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-sunken"
      >
        <div
          className={cx(
            'h-full rounded-full bg-accent',
            value === null
              ? 'w-1/3 animate-progress motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-50'
              : 'transition-[width] duration-200',
          )}
          style={value === null ? undefined : { width: `${String(Math.round(value * 100))}%` }}
        />
      </div>
    </div>
  );
}

/** The download button before there is a file, holding its place. */
export function PendingDownload({ label }: { readonly label: string }) {
  return (
    <Button disabled>
      <Download aria-hidden="true" />
      {label}
    </Button>
  );
}

/** A finished file. `disabled` while new settings are applied, as the file no longer matches. */
export function DownloadLink({
  blob,
  name,
  label,
  primary = true,
  disabled = false,
}: {
  readonly blob: Blob;
  readonly name: string;
  readonly label: string;
  readonly primary?: boolean;
  readonly disabled?: boolean;
}) {
  const text = useWorkspaceText();
  if (disabled) {
    return (
      <Button variant={primary ? 'primary' : 'secondary'} disabled>
        <Download aria-hidden="true" />
        {label}
      </Button>
    );
  }
  return (
    <a
      href={objectUrl(blob)}
      download={name}
      aria-label={text.format(text.messages.actions.downloadFile, { name })}
      className={buttonClassName({ variant: primary ? 'primary' : 'secondary' })}
    >
      <Download aria-hidden="true" />
      {label}
    </a>
  );
}
