/**
 * The name and date tool (AGENTS.md §5, §7): the photo with a white strip below it that carries
 * the name and the date, in Latin or Devanagari script, as large as fits. The fonts are loaded
 * before anything is measured or drawn, and the finished picture goes through the same encoder
 * and verdict as every image tool.
 */
import { NAME_DATE_STRIP } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ImageOutputFormat, StripDateFormat } from '@formtools/shared/tools';
import type { ByteRange } from '@formtools/shared/units';
import { loadFonts, TEXT_FONT_FAMILY, type FontSource } from '../text/fonts';
import { createCanvas, fillWhite, releaseCanvas, type EngineContext } from './canvas';
import type { DecodedImage } from './decode';
import type { Rect } from './geometry';
import { encodeImage, type ImageResult } from './pipeline';
import { MAX_OUTPUT_SIDE, planOutput, type ImageJob } from './plan';
import { renderAt } from './render';
import {
  fitStripText,
  heightWithStrip,
  isValidStripRatio,
  STRIP_STYLE,
  stripHeightIn,
  stripText,
  stripTextBox,
  type FittedText,
  type MeasureText,
} from './strip';

export interface NameDateJob {
  /** Part of the original photo to show, in original pixels; null shows all of it. */
  readonly crop: Rect | null;
  /** Output size, strip included; a missing side follows the photo's aspect ratio. */
  readonly width: number | null;
  readonly height: number | null;
  /** Share of the output height taken by the strip. */
  readonly stripRatio: number;
  /** May be empty when a date is printed. */
  readonly name: string;
  /** Calendar day `YYYY-MM-DD`; null prints the name only. */
  readonly date: string | null;
  readonly dateFormat: StripDateFormat;
  readonly format: ImageOutputFormat;
  readonly range: ByteRange | null;
  readonly quality: number;
  readonly lockDimensions: boolean;
  readonly allowUpscale: boolean;
  readonly dpi: number | null;
}

/** Canvas font string for the strip text at `fontPx`. */
export function stripFont(fontPx: number): string {
  return `${String(STRIP_STYLE.weight)} ${String(fontPx)}px "${TEXT_FONT_FAMILY}", sans-serif`;
}

function measureOn(context: EngineContext): MeasureText {
  return (text, fontPx) => {
    context.font = stripFont(fontPx);
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    const metrics = context.measureText(text);
    return {
      left: metrics.actualBoundingBoxLeft,
      right: metrics.actualBoundingBoxRight,
      ascent: metrics.actualBoundingBoxAscent,
      descent: metrics.actualBoundingBoxDescent,
    };
  };
}

function drawText(context: EngineContext, fitted: FittedText, origin: Rect): void {
  context.save();
  context.font = stripFont(fitted.fontPx);
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillStyle = STRIP_STYLE.color;
  for (const line of fitted.lines) {
    context.fillText(line.text, origin.x + line.x, origin.y + line.baseline);
  }
  context.restore();
}

export async function processNameDate(
  decoded: DecodedImage,
  job: NameDateJob,
  fonts: readonly FontSource[],
): Promise<Result<ImageResult, AppError>> {
  if (!isValidStripRatio(job.stripRatio)) return err(new AppError('INPUT_INVALID'));
  const text = stripText(job.name, job.date, job.dateFormat);
  if (!text.ok) return text;
  const photoJob: ImageJob = {
    crop: job.crop,
    width: job.width,
    height: job.height === null ? null : job.height - stripHeightIn(job.height, job.stripRatio),
    fit: 'cover',
    format: job.format,
    range: job.range,
    quality: job.quality,
    lockDimensions: job.lockDimensions,
    allowUpscale: job.allowUpscale,
    dpi: job.dpi,
    // The strip is white, so a transparent photo is put on white too.
    background: 'white',
  };
  const working = { width: decoded.image.canvas.width, height: decoded.image.canvas.height };
  const planned = planOutput(decoded.original, working, photoJob);
  if (!planned.ok) return planned;
  const photo = planned.value.size;
  const size = {
    width: photo.width,
    height: job.height ?? heightWithStrip(photo.height, job.stripRatio),
  };
  if (size.height > MAX_OUTPUT_SIDE) return err(new AppError('INPUT_INVALID'));
  const strip = stripTextBox(size.width, size.height - photo.height);
  const box = { ...strip, y: photo.height + strip.y };
  const printed = [text.value.name, text.value.date ?? ''].join(' ');
  const fontsReady = await loadFonts(fonts, stripFont(NAME_DATE_STRIP.minFontPx), printed);
  if (!fontsReady.ok) return fontsReady;

  const created = createCanvas(size);
  if (!created.ok) return created;
  const output = created.value;
  try {
    fillWhite(output.context, size);
    const fitted = fitStripText(text.value, box, measureOn(output.context));
    if (fitted === null) return err(new AppError('TEXT_TOO_LONG'));
    const rendered = renderAt(decoded.image, planned.value.render, photo);
    if (!rendered.ok) return rendered;
    output.context.drawImage(rendered.value.canvas, 0, 0);
    releaseCanvas(rendered.value.canvas);
    drawText(output.context, fitted, box);
    const result = await encodeImage(
      output,
      { region: { x: 0, y: 0, ...size }, fit: 'fill', flatten: true },
      size,
      { ...photoJob, width: size.width, height: size.height },
    );
    if (!result.ok || !planned.value.upscaled) return result;
    return ok({ ...result.value, notices: [...result.value.notices, 'upscaled'] });
  } finally {
    releaseCanvas(output.canvas);
  }
}
