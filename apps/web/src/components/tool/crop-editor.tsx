'use client';

/**
 * The crop box (AGENTS.md §6, ADR-0067): the photo, turned and mirrored as chosen, with a box
 * people drag by its middle, corners and sides. Everything the pointer does can be typed as well
 * (the exact pixels below the photo), so the box works without dragging and from a keyboard
 * (WCAG 2.2: 2.1.1, 2.5.7); the drawn box is hidden from assistive technology, which uses the
 * fields.
 */
import {
  CaretsToAxisDashedHorizontal,
  CaretsToAxisDashedVertical,
  RotateCcw,
  RotateCw,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import {
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CROP_ASPECTS, type CropAspect } from '@formtools/shared/tools';
import type { Rect } from '@formtools/tool-engine/image/geometry';
import {
  swapsAxes,
  turnMatrix,
  type OrientationStep,
  type Size,
} from '@formtools/tool-engine/image/orientation';
import { Button } from '@formtools/ui/components/button';
import { Skeleton } from '@formtools/ui/components/skeleton';
import { cx } from '@formtools/ui/cx';
import {
  aspectRatio,
  BOX_FIELDS,
  BOX_HANDLES,
  boxFieldRange,
  movedBox,
  readBoxField,
  reshapedView,
  resizedBox,
  startView,
  stepView,
  turnedSize,
  withBoxField,
  type BoxField,
  type BoxFieldRange,
  type BoxHandle,
  type CropView,
} from '@/lib/tool/crop';
import { SETTINGS_DEBOUNCE_MS } from '@/lib/tool/fields';
import { objectUrl } from '@/lib/tool/object-urls';
import { ChoiceField, MoreSettings, NumberField } from './controls';
import { useDebounced } from './hooks';
import { WorkspaceHeading } from './workspace-heading';
import { useWorkspaceText } from './workspace-text';

/** The smallest box a drag leaves, in CSS pixels on screen, so its handles stay apart. */
const MIN_BOX_CSS_PX = 48;

/** Tallest the photo is drawn, as a share of the screen height, so the box fits in view. */
const STAGE_MAX_HEIGHT = '60svh';

export interface CropEditorProps {
  readonly file: File;
  /** The crop, or null while the photo loads. */
  readonly view: CropView | null;
  /** Width ÷ height of the box, or null for a box of any shape. */
  readonly ratio: number | null;
  /**
   * The shapes people choose from (the crop tool), or null where the shape comes from elsewhere
   * (the passport photo maker takes it from the chosen preset).
   */
  readonly shape: {
    readonly value: CropAspect;
    readonly onChange: (aspect: CropAspect) => void;
  } | null;
  /** The pixels of the photo made from the box, when they differ from the box's own. */
  readonly output?: Size | null;
  readonly onView: (view: CropView) => void;
  /** The photo's size, the right way up, once the browser shows it; null when it cannot. */
  readonly onShown: (upright: Size | null) => void;
}

const STEPS: readonly {
  readonly step: OrientationStep;
  readonly icon: LucideIcon;
  readonly label: 'turnLeft' | 'turnRight' | 'mirror' | 'flip';
}[] = [
  { step: 'turnLeft', icon: RotateCcw, label: 'turnLeft' },
  { step: 'turnRight', icon: RotateCw, label: 'turnRight' },
  // Mirroring swaps the sides of a vertical axis; flipping, the halves of a horizontal one.
  { step: 'mirror', icon: CaretsToAxisDashedVertical, label: 'mirror' },
  { step: 'flip', icon: CaretsToAxisDashedHorizontal, label: 'flip' },
];

export function CropEditor({
  file,
  view,
  ratio,
  shape,
  output = null,
  onView,
  onShown,
}: CropEditorProps) {
  const text = useWorkspaceText();
  const copy = text.messages.settings;
  const id = useId();
  const titleId = `${id}-title`;
  const made = output ?? view?.box ?? null;

  return (
    <section
      aria-labelledby={titleId}
      className="animate-fade-in rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <WorkspaceHeading id={titleId} className="text-base font-semibold">
        {copy.cropTitle}
      </WorkspaceHeading>
      <p className="mt-1 text-sm text-fg-muted">{copy.cropHint}</p>
      <div role="group" aria-label={copy.turnTools} className="mt-4 grid grid-cols-4 gap-1.5">
        {STEPS.map(({ step, icon: Icon, label }) => (
          <button
            key={step}
            type="button"
            disabled={view === null}
            onClick={() => {
              if (view !== null) onView(stepView(view, step, ratio));
            }}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md border border-border-strong bg-surface-raised px-1 py-2 text-center text-xs font-medium text-fg transition-colors duration-150 hover:bg-surface-sunken disabled:pointer-events-none disabled:opacity-50"
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            {copy[label]}
          </button>
        ))}
      </div>
      <Stage file={file} view={view} ratio={ratio} onView={onView} onShown={onShown} />
      <p className="mt-2 text-sm font-medium text-fg tabular-nums">
        {made === null
          ? ' '
          : text.format(output === null ? copy.cropSize : copy.outputSize, {
              width: text.number(made.width),
              height: text.number(made.height),
            })}
      </p>
      <div className="mt-4 space-y-4">
        {shape === null ? null : (
          <ChoiceField
            name={`${id}-shape`}
            legend={copy.shape}
            value={shape.value}
            wrap
            options={CROP_ASPECTS.map((option) => ({ value: option, label: copy.shapes[option] }))}
            onChange={(next) => {
              shape.onChange(next);
              if (view !== null) onView(reshapedView(view, aspectRatio(next)));
            }}
          />
        )}
        {view === null ? null : (
          <MoreSettings summary={copy.exactCrop} reveal={false}>
            <BoxFields id={id} view={view} ratio={ratio} onView={onView} />
          </MoreSettings>
        )}
        <Button
          variant="ghost"
          disabled={view === null}
          onClick={() => {
            if (view !== null) onView(startView(view.upright, ratio));
          }}
        >
          <RotateCcw aria-hidden="true" />
          {copy.startOver}
        </Button>
      </div>
    </section>
  );
}

/** Where the upright photo goes so that, turned about its centre, it fills the stage. */
function photoStyle(view: CropView): CSSProperties {
  const [a, b, c, d] = turnMatrix(view.turn);
  const transform = `matrix(${String(a)}, ${String(b)}, ${String(c)}, ${String(d)}, 0, 0)`;
  if (!swapsAxes(view.turn)) return { inset: 0, transform };
  // Turned sideways, the photo's width runs along the stage's height and the other way round.
  const across = view.upright.width / view.upright.height;
  return {
    width: `${String(across * 100)}%`,
    height: `${String((1 / across) * 100)}%`,
    left: `${String(((1 - across) / 2) * 100)}%`,
    top: `${String(((1 - 1 / across) / 2) * 100)}%`,
    transform,
  };
}

function percent(value: number, whole: number): string {
  return `${String((value / whole) * 100)}%`;
}

interface DragState {
  readonly pointerId: number;
  readonly handle: BoxHandle | 'move';
  readonly start: Rect;
  readonly x: number;
  readonly y: number;
  /** Pixels of the photo per CSS pixel on screen. */
  readonly scale: number;
}

function Stage({
  file,
  view,
  ratio,
  onView,
  onShown,
}: {
  readonly file: File;
  readonly view: CropView | null;
  readonly ratio: number | null;
  readonly onView: (view: CropView) => void;
  readonly onShown: (upright: Size | null) => void;
}) {
  const copy = useWorkspaceText().messages.settings;
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const picture = view === null ? null : turnedSize(view);

  const startDrag = (event: ReactPointerEvent<HTMLElement>, handle: BoxHandle | 'move'): void => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (view === null || picture === null || bounds === undefined || dragRef.current !== null)
      return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      handle,
      start: view.box,
      x: event.clientX,
      y: event.clientY,
      scale: picture.width / bounds.width,
    };
  };

  const moveDrag = (event: ReactPointerEvent<HTMLElement>): void => {
    const state = dragRef.current;
    if (state?.pointerId !== event.pointerId || view === null || picture === null) return;
    const dx = (event.clientX - state.x) * state.scale;
    const dy = (event.clientY - state.y) * state.scale;
    const box =
      state.handle === 'move'
        ? movedBox(state.start, dx, dy, picture)
        : resizedBox(
            state.start,
            state.handle,
            { dx, dy },
            picture,
            ratio,
            Math.ceil(MIN_BOX_CSS_PX * state.scale),
          );
    const { x, y, width, height } = view.box;
    if (box.x !== x || box.y !== y || box.width !== width || box.height !== height) {
      onView({ ...view, box });
    }
  };

  const endDrag = (event: ReactPointerEvent<HTMLElement>): void => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  return (
    <div className="mt-4 flex justify-center rounded-md bg-surface-sunken p-3">
      <div
        ref={stageRef}
        className="relative select-none"
        style={
          picture === null
            ? { width: '100%', aspectRatio: '4 / 3' }
            : {
                aspectRatio: `${String(picture.width)} / ${String(picture.height)}`,
                width: `min(100%, calc(${STAGE_MAX_HEIGHT} * ${String(picture.width / picture.height)}))`,
              }
        }
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <div className="absolute" style={view === null ? { inset: 0 } : photoStyle(view)}>
          <Image
            src={objectUrl(file)}
            alt={copy.cropAlt}
            fill
            unoptimized
            draggable={false}
            sizes="(min-width: 1024px) 40rem, 100vw"
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              onShown({ width: naturalWidth, height: naturalHeight });
            }}
            onError={() => {
              onShown(null);
            }}
            className={view === null ? 'opacity-0' : undefined}
          />
        </div>
        {view === null || picture === null ? (
          <Skeleton className="absolute inset-0" />
        ) : (
          <BoxOverlay box={view.box} picture={picture} onDragStart={startDrag} />
        )}
      </div>
    </div>
  );
}

/** Where each handle sits on the box: centred on its corner or side. */
const HANDLE_PLACES: Readonly<Record<BoxHandle, string>> = {
  nw: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize',
  n: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize',
  ne: 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize',
  e: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  se: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize',
  s: 'left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize',
  sw: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize',
  w: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
};

/** The mark people see at each handle: a bracket at a corner, a bar on a side. */
const HANDLE_MARKS: Readonly<Record<BoxHandle, string>> = {
  nw: 'size-4 border-t-4 border-l-4',
  n: 'h-1 w-6 bg-white',
  ne: 'size-4 border-t-4 border-r-4',
  e: 'h-6 w-1 bg-white',
  se: 'size-4 border-r-4 border-b-4',
  s: 'h-1 w-6 bg-white',
  sw: 'size-4 border-b-4 border-l-4',
  w: 'h-6 w-1 bg-white',
};

/** The box, the photo dimmed outside it, and its handles: 44 px targets (AGENTS.md §6). */
function BoxOverlay({
  box,
  picture,
  onDragStart,
}: {
  readonly box: Rect;
  readonly picture: Size;
  readonly onDragStart: (event: ReactPointerEvent<HTMLElement>, handle: BoxHandle | 'move') => void;
}) {
  const left = percent(box.x, picture.width);
  const top = percent(box.y, picture.height);
  const right = percent(box.x + box.width, picture.width);
  const bottom = percent(box.y + box.height, picture.height);
  const width = percent(box.width, picture.width);
  const height = percent(box.height, picture.height);
  const dim = 'absolute bg-overlay';
  return (
    <div aria-hidden="true" className="absolute inset-0">
      <div className={cx(dim, 'inset-x-0 top-0')} style={{ height: top }} />
      <div className={cx(dim, 'inset-x-0 bottom-0')} style={{ top: bottom }} />
      <div className={cx(dim, 'left-0')} style={{ top, height, width: left }} />
      <div className={cx(dim, 'right-0')} style={{ top, height, left: right }} />
      <div
        data-crop-box=""
        className="absolute cursor-move touch-none outline-2 outline-white"
        style={{ left, top, width, height }}
        onPointerDown={(event) => {
          onDragStart(event, 'move');
        }}
      >
        <span className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/50" />
        <span className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/50" />
        <span className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/50" />
        <span className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/50" />
        {BOX_HANDLES.map((handle) => (
          <span
            key={handle}
            data-crop-handle={handle}
            className={cx(
              'absolute flex size-11 touch-none items-center justify-center',
              HANDLE_PLACES[handle],
            )}
            onPointerDown={(event) => {
              onDragStart(event, handle);
            }}
          >
            <span className={cx('border-white drop-shadow-sm', HANDLE_MARKS[handle])} />
          </span>
        ))}
      </div>
    </div>
  );
}

const FIELD_LABELS: Readonly<
  Record<BoxField, 'cropWidth' | 'cropHeight' | 'cropLeft' | 'cropTop'>
> = {
  width: 'cropWidth',
  height: 'cropHeight',
  x: 'cropLeft',
  y: 'cropTop',
};

/** The box's numbers, typed: the way to crop without dragging. */
function BoxFields({
  id,
  view,
  ratio,
  onView,
}: {
  readonly id: string;
  readonly view: CropView;
  readonly ratio: number | null;
  readonly onView: (view: CropView) => void;
}) {
  const copy = useWorkspaceText().messages.settings;
  const picture = turnedSize(view);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {BOX_FIELDS.map((field) => (
          <BoxNumberField
            key={field}
            id={`${id}-${field}`}
            label={copy[FIELD_LABELS[field]]}
            value={view.box[field]}
            range={boxFieldRange(view.box, picture, ratio, field)}
            onValue={(value) => {
              onView({ ...view, box: withBoxField(view.box, picture, ratio, field, value) });
            }}
          />
        ))}
      </div>
      <p className="text-sm text-fg-muted">{copy.exactCropHint}</p>
    </>
  );
}

/**
 * One number of the box. What people type stays as typed until the box changes another way; a
 * usable number moves the box at once, and a problem shows once typing pauses (ADR-0066).
 */
function BoxNumberField({
  id,
  label,
  value,
  range,
  onValue,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly range: BoxFieldRange;
  readonly onValue: (value: number) => void;
}) {
  const [draft, setDraft] = useState<{ readonly value: number; readonly text: string } | null>(
    null,
  );
  const text = draft !== null && draft.value === value ? draft.text : String(value);
  const settled = useDebounced(text, SETTINGS_DEBOUNCE_MS);
  const live = readBoxField(text, range);
  const problem = !live.ok && !readBoxField(settled, range).ok ? live.problem : undefined;
  return (
    <NumberField
      id={id}
      label={label}
      value={text}
      onChange={(next) => {
        setDraft({ value, text: next });
        const read = readBoxField(next, range);
        if (read.ok && read.value !== value) onValue(read.value);
      }}
      problem={problem}
    />
  );
}
