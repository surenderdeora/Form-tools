'use client';

/**
 * Where files come in (AGENTS.md §6): a button that opens the file picker (on phones it offers
 * the camera too), drag and drop, and pasting an image. The real file input stays in the tab
 * order and shows its focus on the button-like label. The engine starts loading when a pointer
 * or focus reaches the zone, before the first file arrives.
 */
import { FileUp, ImagePlus, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useState, type DragEvent, type RefObject } from 'react';
import { megabytesDown } from '@formtools/shared/units';
import { buttonClassName } from '@formtools/ui/components/button';
import { cx } from '@formtools/ui/cx';
import { useWorkspaceText } from './workspace-text';

export type DropzoneInput = 'image' | 'images' | 'pdf' | 'pdfs';

/** What the file picker offers for each kind of input. */
export const ACCEPT: Readonly<Record<DropzoneInput, string>> = {
  image: 'image/*',
  images: 'image/*',
  pdf: 'application/pdf,.pdf',
  pdfs: 'application/pdf,.pdf',
};

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer.types.includes('Files');
}

export function Dropzone({
  input,
  maxBytes,
  onFiles,
  onIntent,
  compact,
  pasteScope = null,
}: {
  readonly input: DropzoneInput;
  readonly maxBytes: number;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onIntent: () => void;
  /** Files are already queued: a slim bar to add or replace them. */
  readonly compact: boolean;
  /**
   * Where the focus must be for a pasted picture to count, on a page with several tools; null
   * takes a paste anywhere on the page.
   */
  readonly pasteScope?: RefObject<HTMLElement | null> | null;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.dropzone;
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const multiple = input === 'images' || input === 'pdfs';
  const images = input === 'image' || input === 'images';

  useEffect(() => {
    if (!images) return;
    const onPaste = (event: ClipboardEvent): void => {
      if (pasteScope !== null) {
        const scope = pasteScope.current;
        const inside = event.target instanceof Node && scope?.contains(event.target) === true;
        if (!inside) return;
      }
      const pasted = [...(event.clipboardData?.files ?? [])].filter((file) =>
        file.type.startsWith('image/'),
      );
      if (pasted.length === 0) return;
      event.preventDefault();
      onFiles(pasted);
    };
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('paste', onPaste);
    };
  }, [images, onFiles, pasteScope]);

  const choose = {
    image: copy.chooseImage,
    images: copy.chooseImages,
    pdf: copy.choosePdf,
    pdfs: copy.choosePdfs,
  }[input];
  const label = compact
    ? multiple
      ? text.messages.queue.addMore
      : text.messages.queue.replace
    : choose;
  const Icon = images ? ImagePlus : FileUp;

  return (
    // The zone only adds dragging to the file input inside it, which is the control people use.
    <div
      role="presentation"
      onPointerEnter={onIntent}
      onFocusCapture={onIntent}
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(true);
        onIntent();
      }}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(false);
        onFiles([...event.dataTransfer.files]);
      }}
      className={cx(
        'relative rounded-xl border-2 border-dashed text-center transition-colors',
        dragging ? 'border-accent bg-accent-subtle' : 'border-border-strong bg-surface-raised',
        compact
          ? 'flex flex-wrap items-center justify-center gap-x-3 gap-y-1 p-3'
          : 'px-4 py-8 sm:py-10',
      )}
    >
      {compact ? null : (
        <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-accent-subtle text-accent-text">
          <Icon aria-hidden="true" className="size-6" />
        </span>
      )}
      <input
        id={id}
        type="file"
        accept={ACCEPT[input]}
        multiple={multiple}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Cleared so that choosing the same file again still counts as a change.
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
        className="peer sr-only"
      />
      <label
        htmlFor={id}
        className={cx(
          buttonClassName({
            size: compact ? 'md' : 'lg',
            variant: compact ? 'secondary' : 'primary',
          }),
          'cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring',
        )}
      >
        {compact ? <Icon aria-hidden="true" /> : null}
        {label}
      </label>
      <p className={cx('text-sm text-fg-muted', compact ? '' : 'mt-2')}>
        {dragging ? copy.release : multiple ? copy.dropMany : copy.dropOne}
      </p>
      {compact ? null : (
        <>
          <p className="mt-4 text-xs text-fg-subtle">
            {text.format(images ? copy.imageFormats : copy.pdfFormats, {
              maxMb: text.number(megabytesDown(maxBytes)),
            })}
          </p>
          {images ? (
            <p className="mt-1 hidden text-xs text-fg-subtle pointer-fine:block">{copy.paste}</p>
          ) : null}
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-success">
            <ShieldCheck aria-hidden="true" className="size-4" />
            {copy.private}
          </p>
        </>
      )}
    </div>
  );
}
