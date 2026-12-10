/**
 * Crop image (AGENTS.md §5, ADR-0067): the photo turned and mirrored as people choose, a box in
 * whole pixels of the turned photo that stays inside it and keeps the chosen shape, and the
 * engine job that cuts the box out at its own pixels. Pure arithmetic, so every rule is tested
 * without a browser.
 */
import { CROP_ASPECTS, type CropAspect, type ToolDefaults } from '@formtools/shared/tools';
import type { Rect } from '@formtools/tool-engine/image/geometry';
import {
  orientedSize,
  stepOrientation,
  type Orientation,
  type OrientationStep,
  type Size,
} from '@formtools/tool-engine/image/orientation';
import type { ImageJob } from '@formtools/tool-engine/image/plan';
import { CONVERT_FIELDS, planConvert } from './convert';
import {
  readNumberField,
  type FieldProblem,
  type FieldProblems,
  type FieldSpecs,
  type FieldValues,
} from './fields';
import { fieldText } from './size-settings';

export type CropDefaults = Extract<ToolDefaults, { readonly engine: 'image-crop' }>;

export const CROP_FIELDS = {
  aspect: { kind: 'choice', param: 'aspect', options: CROP_ASPECTS },
  format: CONVERT_FIELDS.format,
  quality: CONVERT_FIELDS.quality,
} as const satisfies FieldSpecs;

export type CropSettings = FieldValues<typeof CROP_FIELDS>;
export type CropProblems = FieldProblems<typeof CROP_FIELDS>;

/** The settings the page starts with: the tool's shape, format and quality. */
export function cropDefaults(defaults: CropDefaults): CropSettings {
  return {
    aspect: defaults.aspect,
    format: defaults.format,
    quality: fieldText(Math.round(defaults.quality * 100)),
  };
}

export type CropPlan =
  | { readonly ok: true; readonly job: ImageJob }
  | { readonly ok: false; readonly problems: CropProblems };

/**
 * The job for the settings, without the box (cropJob adds it), or what to fix first. The output
 * is written like the converter's: the format at the quality, transparency kept where it can be.
 */
export function planCrop(settings: CropSettings): CropPlan {
  const plan = planConvert({ format: settings.format, quality: settings.quality, dpi: '' });
  if (plan.ok) return plan;
  // Without a DPI, the quality is the only setting that can have a problem.
  const { quality } = plan.problems;
  return { ok: false, problems: quality === undefined ? {} : { quality } };
}

/** Width and height of each shape; a free box has none. */
const ASPECT_SIDES: Readonly<Record<CropAspect, Size | null>> = {
  free: null,
  '1x1': { width: 1, height: 1 },
  '3x4': { width: 3, height: 4 },
  '4x3': { width: 4, height: 3 },
  '35x45': { width: 35, height: 45 },
  '16x9': { width: 16, height: 9 },
};

/** Width ÷ height of the shape, or null for a free box. */
export function aspectRatio(aspect: CropAspect): number | null {
  const sides = ASPECT_SIDES[aspect];
  return sides === null ? null : sides.width / sides.height;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The largest box of `ratio` in the middle of the picture; the whole picture without a ratio. */
export function largestBox(picture: Size, ratio: number | null): Rect {
  let width = picture.width;
  let height = picture.height;
  if (ratio !== null && picture.width / picture.height > ratio) {
    width = clamp(Math.round(picture.height * ratio), 1, picture.width);
  } else if (ratio !== null) {
    height = clamp(Math.round(picture.width / ratio), 1, picture.height);
  }
  return {
    x: Math.floor((picture.width - width) / 2),
    y: Math.floor((picture.height - height) / 2),
    width,
    height,
  };
}

/** The box moved by (dx, dy) pixels and kept inside the picture. */
export function movedBox(start: Rect, dx: number, dy: number, picture: Size): Rect {
  return {
    ...start,
    x: clamp(Math.round(start.x + dx), 0, picture.width - start.width),
    y: clamp(Math.round(start.y + dy), 0, picture.height - start.height),
  };
}

/** Where a box is held: a corner or a side, named like the points of a compass. */
export const BOX_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type BoxHandle = (typeof BOX_HANDLES)[number];

export interface Drag {
  readonly dx: number;
  readonly dy: number;
}

/**
 * The box with `handle` dragged by `drag` (pixels of the picture): inside the picture, with
 * sides of at least `min` pixels where the picture has room, and of `ratio` (width ÷ height)
 * when the box has a shape. A free box moves only the sides that are held. A shaped box keeps
 * the opposite corner in place, or, held by a side, grows evenly on both sides of its middle.
 */
export function resizedBox(
  start: Rect,
  handle: BoxHandle,
  drag: Drag,
  picture: Size,
  ratio: number | null,
  min: number,
): Rect {
  if (ratio === null) return freeResize(start, handle, drag, picture, min);
  return handle.length === 2
    ? cornerResize(start, handle, drag, picture, ratio, min)
    : sideResize(start, handle, drag, picture, ratio, min);
}

function freeResize(start: Rect, handle: BoxHandle, drag: Drag, picture: Size, min: number): Rect {
  const minWidth = Math.min(min, picture.width);
  const minHeight = Math.min(min, picture.height);
  let left = start.x;
  let right = start.x + start.width;
  let top = start.y;
  let bottom = start.y + start.height;
  if (handle.includes('w'))
    left = clamp(Math.round(left + drag.dx), 0, Math.max(0, right - minWidth));
  if (handle.includes('e')) {
    right = clamp(
      Math.round(right + drag.dx),
      Math.min(left + minWidth, picture.width),
      picture.width,
    );
  }
  if (handle.includes('n'))
    top = clamp(Math.round(top + drag.dy), 0, Math.max(0, bottom - minHeight));
  if (handle.includes('s')) {
    bottom = clamp(
      Math.round(bottom + drag.dy),
      Math.min(top + minHeight, picture.height),
      picture.height,
    );
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The width a shaped box may have: at least `min` a side where `room` allows, at most `room`. */
function shapedWidth(wanted: number, room: Size, ratio: number, min: number): number {
  const most = Math.max(1, Math.min(room.width, Math.floor(room.height * ratio)));
  const least = Math.min(most, Math.max(min, Math.ceil(min * ratio)));
  return clamp(Math.round(wanted), least, most);
}

function cornerResize(
  start: Rect,
  handle: BoxHandle,
  drag: Drag,
  picture: Size,
  ratio: number,
  min: number,
): Rect {
  const growsRight = handle.includes('e');
  const growsDown = handle.includes('s');
  // The opposite corner stays where it is.
  const anchorX = growsRight ? start.x : start.x + start.width;
  const anchorY = growsDown ? start.y : start.y + start.height;
  const byWidth = start.width + (growsRight ? drag.dx : -drag.dx);
  const byHeight = (start.height + (growsDown ? drag.dy : -drag.dy)) * ratio;
  // The box follows the direction the pointer moved further in.
  const wanted =
    Math.abs(byWidth - start.width) >= Math.abs(byHeight - start.height * ratio)
      ? byWidth
      : byHeight;
  const room = {
    width: growsRight ? picture.width - anchorX : anchorX,
    height: growsDown ? picture.height - anchorY : anchorY,
  };
  const width = shapedWidth(wanted, room, ratio, min);
  const height = clamp(Math.round(width / ratio), 1, room.height);
  return {
    x: growsRight ? anchorX : anchorX - width,
    y: growsDown ? anchorY : anchorY - height,
    width,
    height,
  };
}

function sideResize(
  start: Rect,
  handle: BoxHandle,
  drag: Drag,
  picture: Size,
  ratio: number,
  min: number,
): Rect {
  if (handle === 'e' || handle === 'w') {
    const growsRight = handle === 'e';
    const anchorX = growsRight ? start.x : start.x + start.width;
    const room = {
      width: growsRight ? picture.width - anchorX : anchorX,
      height: picture.height,
    };
    const width = shapedWidth(start.width + (growsRight ? drag.dx : -drag.dx), room, ratio, min);
    const height = clamp(Math.round(width / ratio), 1, picture.height);
    const middle = start.y + start.height / 2;
    return {
      x: growsRight ? anchorX : anchorX - width,
      y: clamp(Math.round(middle - height / 2), 0, picture.height - height),
      width,
      height,
    };
  }
  // A box held by its top or bottom: the same, with width and height swapped.
  const turned = sideResize(
    { x: start.y, y: start.x, width: start.height, height: start.width },
    handle === 's' ? 'e' : 'w',
    { dx: drag.dy, dy: drag.dx },
    { width: picture.height, height: picture.width },
    1 / ratio,
    min,
  );
  return { x: turned.y, y: turned.x, width: turned.height, height: turned.width };
}

/** The exact numbers of a box, which people can type instead of dragging it. */
export const BOX_FIELDS = ['width', 'height', 'x', 'y'] as const;
export type BoxField = (typeof BOX_FIELDS)[number];

export interface BoxFieldRange {
  readonly min: number;
  readonly max: number;
}

/** The whole numbers a field may take: sizes up to the picture's, positions inside it. */
export function boxFieldRange(
  box: Rect,
  picture: Size,
  ratio: number | null,
  field: BoxField,
): BoxFieldRange {
  switch (field) {
    case 'width':
      return {
        min: 1,
        max:
          ratio === null
            ? picture.width
            : Math.max(1, Math.min(picture.width, Math.floor(picture.height * ratio))),
      };
    case 'height':
      return {
        min: 1,
        max:
          ratio === null
            ? picture.height
            : Math.max(1, Math.min(picture.height, Math.floor(picture.width / ratio))),
      };
    case 'x':
      return { min: 0, max: picture.width - box.width };
    case 'y':
      return { min: 0, max: picture.height - box.height };
  }
}

/**
 * The box with `field` set to `value`, a number in its range. A shaped box changes its other
 * side with it, and a box that no longer fits where it starts moves back inside the picture.
 */
export function withBoxField(
  box: Rect,
  picture: Size,
  ratio: number | null,
  field: BoxField,
  value: number,
): Rect {
  let { x, y, width, height } = box;
  switch (field) {
    case 'width':
      width = value;
      if (ratio !== null) height = clamp(Math.round(value / ratio), 1, picture.height);
      break;
    case 'height':
      height = value;
      if (ratio !== null) width = clamp(Math.round(value * ratio), 1, picture.width);
      break;
    case 'x':
      x = value;
      break;
    case 'y':
      y = value;
      break;
  }
  return {
    x: Math.min(x, picture.width - width),
    y: Math.min(y, picture.height - height),
    width,
    height,
  };
}

/** The whole number typed in a box field, or why it cannot be used. */
export function readBoxField(
  text: string,
  range: BoxFieldRange,
):
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly problem: FieldProblem } {
  const read = readNumberField({ kind: 'number', param: '', ...range, whole: true }, text);
  if (!read.ok) return read;
  return read.value === null
    ? { ok: false, problem: { kind: 'required' } }
    : { ok: true, value: read.value };
}

/** The crop of one photo, in whole pixels of the photo as turned. */
export interface CropView {
  /** The photo as the browser shows it, the right way up. */
  readonly upright: Size;
  /** Turns and mirroring people chose, applied to the upright photo. */
  readonly turn: Orientation;
  readonly box: Rect;
}

/** The photo as turned, which the box is measured in. */
export function turnedSize(view: CropView): Size {
  return orientedSize(view.upright, view.turn);
}

/** A photo as it arrives: upright, with the largest box of the shape. */
export function startView(upright: Size, aspect: CropAspect): CropView {
  return { upright, turn: 1, box: largestBox(upright, aspectRatio(aspect)) };
}

/**
 * The view after a turn or mirror: a free box goes along with the picture, so it keeps what it
 * showed; a shaped box would change shape when turned, so it becomes the largest box again.
 */
export function stepView(view: CropView, step: OrientationStep, aspect: CropAspect): CropView {
  const picture = turnedSize(view);
  const turn = stepOrientation(view.turn, step);
  const { x, y, width, height } = view.box;
  const ratio = aspectRatio(aspect);
  switch (step) {
    case 'mirror':
      return { ...view, turn, box: { ...view.box, x: picture.width - x - width } };
    case 'flip':
      return { ...view, turn, box: { ...view.box, y: picture.height - y - height } };
    case 'turnRight':
      return {
        ...view,
        turn,
        box:
          ratio === null
            ? { x: picture.height - y - height, y: x, width: height, height: width }
            : largestBox(orientedSize(view.upright, turn), ratio),
      };
    case 'turnLeft':
      return {
        ...view,
        turn,
        box:
          ratio === null
            ? { x: y, y: picture.width - x - width, width: height, height: width }
            : largestBox(orientedSize(view.upright, turn), ratio),
      };
  }
}

/** The view with another shape: the largest box of it, or the same box when it is free. */
export function reshapedView(view: CropView, aspect: CropAspect): CropView {
  const ratio = aspectRatio(aspect);
  return ratio === null ? view : { ...view, box: largestBox(turnedSize(view), ratio) };
}

/** The photo's job: the box cut out of the photo as turned, at the box's own pixels. */
export function cropJob(job: ImageJob, view: CropView): ImageJob {
  return { ...job, crop: view.box };
}

/** The queue key of a photo's crop: the settings, the turn and the box. */
export function cropKey(settingsKey: string, view: CropView): string {
  const { x, y, width, height } = view.box;
  return `${settingsKey}&turn=${String(view.turn)}&box=${[x, y, width, height].join(',')}`;
}
