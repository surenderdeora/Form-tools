/**
 * Page geometry in PDF units: points, 72 to the inch, measured from the bottom left. Pure
 * arithmetic, shared by drawing pages (pdf.js) and placing images on pages (JPG to PDF).
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import type { PdfPageSize } from '@formtools/shared/tools';
import { MM_PER_INCH } from '@formtools/shared/units';
import type { Density } from '../image/jpeg';
import type { PdfRect, Size } from '../image/orientation';

/** PDF user space has 72 units per inch. */
export const POINTS_PER_INCH = 72;

/** Paper sizes in points, portrait: ISO A4 (210 × 297 mm) and US Letter (8.5 × 11 in). */
export const PAPER_POINTS: Readonly<Record<Exclude<PdfPageSize, 'fit'>, Size>> = {
  a4: {
    width: (210 / MM_PER_INCH) * POINTS_PER_INCH,
    height: (297 / MM_PER_INCH) * POINTS_PER_INCH,
  },
  letter: { width: 8.5 * POINTS_PER_INCH, height: 11 * POINTS_PER_INCH },
};

/** Pixels of a page of `points` drawn at `dpi`, at least one in each direction. */
export function pixelSize(points: Size, dpi: number): Size {
  const scale = dpi / POINTS_PER_INCH;
  return {
    width: Math.max(1, Math.round(points.width * scale)),
    height: Math.max(1, Math.round(points.height * scale)),
  };
}

export function mmToPoints(mm: number): number {
  return (mm / MM_PER_INCH) * POINTS_PER_INCH;
}

function isStatedDpi(dpi: number): boolean {
  return dpi >= PDF_LIMITS.minStatedDpi && dpi <= PDF_LIMITS.maxStatedDpi;
}

/**
 * The printed size of an image in points: its pixels at the resolution it states, so a 300 dpi
 * scan of an A4 page is A4 again; one point per pixel when it states none, or a mistaken one.
 */
export function naturalSize(pixels: Size, density: Density | null): Size {
  const stated = density !== null && isStatedDpi(density.x) && isStatedDpi(density.y);
  const x = stated ? density.x : POINTS_PER_INCH;
  const y = stated ? density.y : POINTS_PER_INCH;
  return {
    width: (pixels.width / x) * POINTS_PER_INCH,
    height: (pixels.height / y) * POINTS_PER_INCH,
  };
}

export interface PageLayout {
  /** Page size in points. */
  readonly page: Size;
  /** Where the image goes on the page. */
  readonly rect: PdfRect;
}

/**
 * The page for an image of `natural` size. On A4 or Letter the page turns to match the image
 * (landscape for a wide one) and the image sits centred inside the margins, made smaller when
 * it does not fit and never larger. With 'fit' the page is the image plus the margins. Pages stay
 * within the largest size PDF readers support.
 */
export function layoutPage(natural: Size, pageSize: PdfPageSize, margin: number): PageLayout {
  if (pageSize === 'fit') {
    const room = PDF_LIMITS.maxPagePoints - 2 * margin;
    const scale = Math.min(1, room / natural.width, room / natural.height);
    const width = natural.width * scale;
    const height = natural.height * scale;
    return {
      page: { width: width + 2 * margin, height: height + 2 * margin },
      rect: { x: margin, y: margin, width, height },
    };
  }
  const paper = PAPER_POINTS[pageSize];
  const page =
    natural.width > natural.height ? { width: paper.height, height: paper.width } : paper;
  const scale = Math.min(
    1,
    (page.width - 2 * margin) / natural.width,
    (page.height - 2 * margin) / natural.height,
  );
  const width = natural.width * scale;
  const height = natural.height * scale;
  return {
    page,
    rect: { x: (page.width - width) / 2, y: (page.height - height) / 2, width, height },
  };
}
