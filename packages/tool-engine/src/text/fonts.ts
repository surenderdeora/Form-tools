/**
 * Fonts for text drawn on canvases (AGENTS.md §7: fonts are loaded before drawing). The caller
 * hands over the font files the site serves; every face is registered under one family with its
 * unicode range, so the browser picks the Latin or the Devanagari face per character, as CSS
 * does. Works on the main thread (document.fonts) and in workers that have a FontFaceSet
 * (self.fonts); where a worker has none, the tool draws on the main thread instead.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';

export interface FontSource {
  /** Absolute URL of a WOFF2 file (workers resolve relative URLs against their own script). */
  readonly url: string;
  /** CSS unicode-range of the characters in the file. */
  readonly unicodeRange: string;
  /** CSS font-weight: one weight, or the range of a variable font such as `100 900`. */
  readonly weight: string;
}

/** The family every loaded face is registered under. */
export const TEXT_FONT_FAMILY = 'Tool Text';

/** The FontFaceSet of this thread, or null where it has none (workers in some browsers). */
export function fontFaceSet(): FontFaceSet | null {
  if (typeof document !== 'undefined') return document.fonts;
  // A worker's set is `self.fonts`, which the DOM typings do not declare.
  const fonts: unknown = Reflect.get(globalThis, 'fonts');
  return typeof FontFaceSet === 'function' && fonts instanceof FontFaceSet ? fonts : null;
}

/** Whether this thread can load fonts for canvas text. */
export function canLoadFonts(): boolean {
  return typeof FontFace === 'function' && fontFaceSet() !== null;
}

/** Faces loaded or loading on this thread, by source. */
const faces = new Map<string, Promise<FontFace | null>>();

function loadFace(set: FontFaceSet, source: FontSource): Promise<FontFace | null> {
  const key = JSON.stringify([source.url, source.unicodeRange, source.weight]);
  const known = faces.get(key);
  if (known !== undefined) return known;
  const pending = fetchFace(set, source);
  faces.set(key, pending);
  // A failure is forgotten, so the next attempt can succeed (a flaky connection).
  void pending.then((face) => {
    if (face === null) faces.delete(key);
  });
  return pending;
}

async function fetchFace(set: FontFaceSet, source: FontSource): Promise<FontFace | null> {
  try {
    const response = await fetch(source.url);
    if (!response.ok) return null;
    const face = new FontFace(TEXT_FONT_FAMILY, await response.arrayBuffer(), {
      unicodeRange: source.unicodeRange,
      weight: source.weight,
    });
    await face.load();
    set.add(face);
    return face;
  } catch {
    return null;
  }
}

/**
 * Loads the faces, then waits until `font` (a canvas font string using TEXT_FONT_FAMILY) can draw
 * every character of `text` with them. FONT_LOAD_FAILED when a file cannot be fetched or read.
 */
export async function loadFonts(
  sources: readonly FontSource[],
  font: string,
  text: string,
): Promise<Result<true, AppError>> {
  const set = fontFaceSet();
  if (set === null || typeof FontFace !== 'function') return err(new AppError('FONT_LOAD_FAILED'));
  const loaded = await Promise.all(sources.map((source) => loadFace(set, source)));
  if (loaded.includes(null)) return err(new AppError('FONT_LOAD_FAILED'));
  try {
    await set.load(font, text);
    return set.check(font, text) ? ok(true) : err(new AppError('FONT_LOAD_FAILED'));
  } catch {
    // An invalid font string.
    return err(new AppError('FONT_LOAD_FAILED'));
  }
}
