/**
 * Draws the working image into an output canvas (AGENTS.md §7): the chosen region, placed by the
 * fit rule, on white where the output cannot be transparent. Every size the target search tries
 * is drawn from the working image again, so shrinking twice never blurs twice.
 */
import type { AppError } from '@formtools/shared/errors';
import { ok, type Result } from '@formtools/shared/result';
import {
  createCanvas,
  fillWhite,
  releaseCanvas,
  smooth,
  type CanvasPair,
  type EngineCanvas,
} from './canvas';
import { clipCrop, downscaleSteps, placement, type Fit, type Rect } from './geometry';
import type { Size } from './orientation';

export interface RenderPlan {
  /**
   * Part of the working image to show, in working-image pixels. It may reach past the edges (a
   * zoomed-out passport crop); that part stays background.
   */
  readonly region: Rect;
  readonly fit: Fit;
  /** White under transparent pixels and around a contained picture (JPEG cannot be transparent). */
  readonly flatten: boolean;
}

export interface RenderOptions {
  /** The pixels will be read back (PNG quantization). */
  readonly readback?: boolean;
}

export function renderAt(
  image: CanvasPair,
  plan: RenderPlan,
  size: Size,
  options: RenderOptions = {},
): Result<CanvasPair, AppError> {
  const output = createCanvas(size, options);
  if (!output.ok) return output;
  const { context } = output.value;
  if (plan.flatten) fillWhite(context, size);
  const regionSize = { width: plan.region.width, height: plan.region.height };
  const { source, target } = placement(regionSize, size, plan.fit);
  const wanted = { ...source, x: plan.region.x + source.x, y: plan.region.y + source.y };
  const visible = clipCrop(
    wanted,
    { width: image.canvas.width, height: image.canvas.height },
    target,
  );
  if (visible === null) return output;
  const drawn = drawScaled(image.canvas, visible.source, output.value, visible.target);
  if (!drawn.ok) {
    releaseCanvas(output.value.canvas);
    return drawn;
  }
  return output;
}

/**
 * Draws `from` (a part of `source`) into `to` on `output`. Reductions of more than half go
 * through intermediate canvases that halve each time, because one large reduction in a single
 * drawImage skips pixels and looks jagged.
 */
function drawScaled(
  source: EngineCanvas,
  from: Rect,
  output: CanvasPair,
  to: Rect,
): Result<true, AppError> {
  const steps = downscaleSteps(
    { width: Math.max(1, Math.round(from.width)), height: Math.max(1, Math.round(from.height)) },
    { width: Math.max(1, Math.round(to.width)), height: Math.max(1, Math.round(to.height)) },
  ).slice(0, -1);
  let current: EngineCanvas = source;
  let area: Rect = from;
  let intermediate: CanvasPair | null = null;
  for (const step of steps) {
    const next = createCanvas(step);
    if (!next.ok) {
      if (intermediate !== null) releaseCanvas(intermediate.canvas);
      return next;
    }
    smooth(next.value.context);
    next.value.context.drawImage(
      current,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      step.width,
      step.height,
    );
    if (intermediate !== null) releaseCanvas(intermediate.canvas);
    intermediate = next.value;
    current = next.value.canvas;
    area = { x: 0, y: 0, ...step };
  }
  smooth(output.context);
  output.context.drawImage(
    current,
    area.x,
    area.y,
    area.width,
    area.height,
    to.x,
    to.y,
    to.width,
    to.height,
  );
  if (intermediate !== null) releaseCanvas(intermediate.canvas);
  return ok(true);
}

/**
 * Keeps the most recent rendering: the search encodes one size at several qualities before it
 * moves to the next size.
 */
export class RenderCache {
  private current: { readonly size: Size; readonly pair: CanvasPair } | null = null;

  constructor(
    private readonly image: CanvasPair,
    private readonly plan: RenderPlan,
    private readonly options: RenderOptions = {},
  ) {}

  at(size: Size): Result<CanvasPair, AppError> {
    if (this.current?.size.width === size.width && this.current.size.height === size.height) {
      return ok(this.current.pair);
    }
    this.release();
    const rendered = renderAt(this.image, this.plan, size, this.options);
    if (rendered.ok) this.current = { size, pair: rendered.value };
    return rendered;
  }

  release(): void {
    if (this.current !== null) releaseCanvas(this.current.pair.canvas);
    this.current = null;
  }
}
