/**
 * The name and date strip (AGENTS.md §7): a white strip under the photo with the name and the
 * date, set as large as fits. The layout is pure arithmetic over text measurements, so every rule
 * is tested without a browser; name-date.ts measures and draws on a real canvas.
 */
import { NAME_DATE_STRIP } from '@formtools/shared/constants';
import { parseDayKey } from '@formtools/shared/dates';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { STRIP_DATE_FORMATS, type StripDateFormat } from '@formtools/shared/tools';
import type { Rect } from './geometry';
import type { Size } from './orientation';

export const STRIP_STYLE = {
  /** Paper left and right of the text, as a share of the output width. */
  paddingX: 0.05,
  /** Paper above and below the text, as a share of the strip height. */
  paddingY: 0.12,
  /** Space between lines, as a share of the font size. */
  lineGap: 0.2,
  weight: 600,
  color: '#000000',
} as const;

const DATE_SEPARATORS: Readonly<Record<StripDateFormat, string>> = {
  'DD/MM/YYYY': '/',
  'DD-MM-YYYY': '-',
  'DD.MM.YYYY': '.',
};

/** A calendar day (`YYYY-MM-DD`) printed in the format, or null for an impossible date. */
export function formatStripDate(day: string, format: StripDateFormat): string | null {
  const date = parseDayKey(day);
  if (date === null) return null;
  return [
    String(date.day).padStart(2, '0'),
    String(date.month).padStart(2, '0'),
    String(date.year).padStart(4, '0'),
  ].join(DATE_SEPARATORS[format]);
}

/** A typed name made printable: composed characters (NFC), single spaces, nothing around it. */
export function normalizeName(name: string): string {
  return name.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

export interface StripText {
  /** Empty when only the date is printed. */
  readonly name: string;
  /** The formatted date; null when only the name is printed. */
  readonly date: string | null;
}

/**
 * The text to print: INPUT_INVALID for an unknown format, a name that is too long or holds
 * control characters, or nothing to print at all; DATE_INVALID for an impossible date.
 */
export function stripText(
  name: string,
  day: string | null,
  format: StripDateFormat,
): Result<StripText, AppError> {
  const printable = normalizeName(name);
  const valid =
    STRIP_DATE_FORMATS.includes(format) &&
    Array.from(printable).length <= NAME_DATE_STRIP.maxNameLength &&
    !/\p{Cc}/u.test(printable);
  if (!valid) return err(new AppError('INPUT_INVALID'));
  const date = day === null ? null : formatStripDate(day, format);
  if (day !== null && date === null) return err(new AppError('DATE_INVALID'));
  if (printable === '' && date === null) return err(new AppError('INPUT_INVALID'));
  return ok({ name: printable, date });
}

/**
 * The ways to set the text, best first: the name on one line, then broken into two lines at each
 * space. The date always comes last, on its own line.
 */
export function lineCandidates(text: StripText): string[][] {
  const date = text.date === null ? [] : [text.date];
  if (text.name === '') return [date];
  const words = text.name.split(' ');
  const candidates = [[text.name, ...date]];
  for (let cut = 1; cut < words.length; cut += 1) {
    candidates.push([words.slice(0, cut).join(' '), words.slice(cut).join(' '), ...date]);
  }
  return candidates;
}

/** The ink of a line at one font size, as canvas TextMetrics reports it. */
export interface LineMetrics {
  /** Ink to the left of the drawing point (actualBoundingBoxLeft). */
  readonly left: number;
  /** Ink to the right of the drawing point (actualBoundingBoxRight). */
  readonly right: number;
  /** Ink above the baseline. */
  readonly ascent: number;
  /** Ink below the baseline. */
  readonly descent: number;
}

export type MeasureText = (text: string, fontPx: number) => LineMetrics;

export interface PlacedLine {
  readonly text: string;
  /** Drawing point (left-aligned, alphabetic baseline), relative to the text box. */
  readonly x: number;
  readonly baseline: number;
}

export interface FittedText {
  readonly fontPx: number;
  readonly lines: readonly PlacedLine[];
}

/** The lines at `fontPx`, their ink centred in `box`; null when they do not fit. */
export function placeLines(
  lines: readonly string[],
  fontPx: number,
  box: Size,
  measure: MeasureText,
): FittedText | null {
  if (lines.length === 0) return null;
  const measured = lines.map((text) => ({ text, ...measure(text, fontPx) }));
  const gap = fontPx * STRIP_STYLE.lineGap;
  const width = Math.max(...measured.map((line) => line.left + line.right));
  const height =
    measured.reduce((sum, line) => sum + line.ascent + line.descent, 0) + gap * (lines.length - 1);
  if (width > box.width || height > box.height) return null;
  let top = (box.height - height) / 2;
  const placed = measured.map((line) => {
    const baseline = top + line.ascent;
    top += line.ascent + line.descent + gap;
    // Ink from x − left to x + right, centred on the box.
    return {
      text: line.text,
      x: Math.round(box.width / 2 + (line.left - line.right) / 2),
      baseline: Math.round(baseline),
    };
  });
  return { fontPx, lines: placed };
}

/** The largest whole font size, at least `minFontPx`, at which the lines fit; null if none. */
export function fitLines(
  lines: readonly string[],
  box: Size,
  measure: MeasureText,
  minFontPx: number,
): FittedText | null {
  let best = placeLines(lines, minFontPx, box, measure);
  if (best === null) return null;
  let low = minFontPx;
  let high = Math.max(minFontPx, Math.floor(box.height));
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const placed = placeLines(lines, middle, box, measure);
    if (placed === null) {
      high = middle - 1;
    } else {
      low = middle;
      best = placed;
    }
  }
  return best;
}

/** The candidate that gets the largest text; on a tie the earlier one (fewer lines). */
export function fitStripText(
  text: StripText,
  box: Size,
  measure: MeasureText,
  minFontPx: number = NAME_DATE_STRIP.minFontPx,
): FittedText | null {
  let best: FittedText | null = null;
  for (const lines of lineCandidates(text)) {
    const fitted = fitLines(lines, box, measure, minFontPx);
    if (fitted !== null && (best === null || fitted.fontPx > best.fontPx)) best = fitted;
  }
  return best;
}

export function isValidStripRatio(ratio: number): boolean {
  return (
    Number.isFinite(ratio) && ratio >= NAME_DATE_STRIP.minRatio && ratio <= NAME_DATE_STRIP.maxRatio
  );
}

/** Height of the strip in an output `height` pixels high. */
export function stripHeightIn(height: number, ratio: number): number {
  return Math.max(1, Math.round(height * ratio));
}

/** Height of an output whose photo part is `photoHeight` pixels high. */
export function heightWithStrip(photoHeight: number, ratio: number): number {
  return Math.max(photoHeight + 1, Math.round(photoHeight / (1 - ratio)));
}

/** Where the text may go in a strip `width` × `stripHeight` (padding removed). */
export function stripTextBox(width: number, stripHeight: number): Rect {
  const x = Math.round(width * STRIP_STYLE.paddingX);
  const y = Math.round(stripHeight * STRIP_STYLE.paddingY);
  return { x, y, width: width - 2 * x, height: stripHeight - 2 * y };
}
