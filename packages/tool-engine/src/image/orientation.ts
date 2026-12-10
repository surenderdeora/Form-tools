/**
 * EXIF orientation (Exif 2.32, tag 0x0112). One table describes all eight values; the canvas and
 * PDF transforms are both derived from it, so they cannot disagree.
 */

export const ORIENTATIONS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

export function isOrientation(value: number): value is Orientation {
  return (ORIENTATIONS as readonly number[]).includes(value);
}

/**
 * Where a stored pixel appears once the orientation is applied, as fractions of the displayed
 * image: displayedX = cx·c + rx·r + x0 and displayedY = cy·c + ry·r + y0, where c and r are the
 * stored column and row as fractions (0 = left/top, 1 = right/bottom).
 */
interface OrientationMap {
  readonly cx: number;
  readonly rx: number;
  readonly x0: number;
  readonly cy: number;
  readonly ry: number;
  readonly y0: number;
}

const MAPS: Readonly<Record<Orientation, OrientationMap>> = {
  // Row 0 is the visual top, column 0 the visual left.
  1: { cx: 1, rx: 0, x0: 0, cy: 0, ry: 1, y0: 0 },
  // Row 0 top, column 0 right (mirrored).
  2: { cx: -1, rx: 0, x0: 1, cy: 0, ry: 1, y0: 0 },
  // Row 0 bottom, column 0 right (turned 180°).
  3: { cx: -1, rx: 0, x0: 1, cy: 0, ry: -1, y0: 1 },
  // Row 0 bottom, column 0 left (flipped).
  4: { cx: 1, rx: 0, x0: 0, cy: 0, ry: -1, y0: 1 },
  // Row 0 left, column 0 top (transposed).
  5: { cx: 0, rx: 1, x0: 0, cy: 1, ry: 0, y0: 0 },
  // Row 0 right, column 0 top (turned 90° clockwise).
  6: { cx: 0, rx: -1, x0: 1, cy: 1, ry: 0, y0: 0 },
  // Row 0 right, column 0 bottom (transverse).
  7: { cx: 0, rx: -1, x0: 1, cy: -1, ry: 0, y0: 1 },
  // Row 0 left, column 0 bottom (turned 90° counter-clockwise).
  8: { cx: 0, rx: 1, x0: 0, cy: -1, ry: 0, y0: 1 },
};

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Orientations 5–8 swap width and height. */
export function swapsAxes(orientation: Orientation): boolean {
  return orientation >= 5;
}

export function orientedSize(stored: Size, orientation: Orientation): Size {
  return swapsAxes(orientation) ? { width: stored.height, height: stored.width } : stored;
}

/** Affine matrix [a, b, c, d, e, f] in the order used by canvas `setTransform` and PDF `cm`. */
export type Matrix = readonly [number, number, number, number, number, number];

/**
 * Canvas transform that draws a stored image (`drawImage(source, 0, 0)`) upright into a canvas of
 * the displayed size, scaling it to `displayed` at the same time.
 */
export function canvasMatrix(orientation: Orientation, stored: Size, displayed: Size): Matrix {
  const map = MAPS[orientation];
  return [
    (displayed.width * map.cx) / stored.width,
    (displayed.height * map.cy) / stored.width,
    (displayed.width * map.rx) / stored.height,
    (displayed.height * map.ry) / stored.height,
    displayed.width * map.x0,
    displayed.height * map.y0,
  ];
}

export interface PdfRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * PDF `cm` matrix that paints an image XObject upright into `rect` (PDF units, y up). An image
 * XObject occupies the unit square with its first row at the top.
 */
export function pdfMatrix(orientation: Orientation, rect: PdfRect): Matrix {
  const map = MAPS[orientation];
  // Image space: u = c and v = 1 − r. Displayed: X = x + w·dx and Y = y + h·(1 − dy).
  return [
    rect.width * map.cx,
    -rect.height * map.cy,
    -rect.width * map.rx,
    rect.height * map.ry,
    rect.x + rect.width * (map.rx + map.x0),
    rect.y + rect.height * (1 - map.ry - map.y0),
  ];
}

/** Applies `matrix` to a point. */
export function transformPoint(matrix: Matrix, x: number, y: number): readonly [number, number] {
  const [a, b, c, d, e, f] = matrix;
  return [a * x + c * y + e, b * x + d * y + f];
}

/** A turn or a mirror of the picture as it is shown, as the crop tool offers them. */
export const ORIENTATION_STEPS = ['turnLeft', 'turnRight', 'mirror', 'flip'] as const;
export type OrientationStep = (typeof ORIENTATION_STEPS)[number];

const STEP_ORIENTATIONS: Readonly<Record<OrientationStep, Orientation>> = {
  turnLeft: 8,
  turnRight: 6,
  // Left and right swap places.
  mirror: 2,
  // Top and bottom swap places.
  flip: 4,
};

/**
 * The orientation that applies `first` and then `second`, such as a photo's Exif orientation and
 * then the turns someone chose.
 */
export function combineOrientations(first: Orientation, second: Orientation): Orientation {
  const map = compose(MAPS[first], MAPS[second]);
  // Always found: turning and mirroring one of the eight orientations gives one of them again.
  return ORIENTATIONS.find((candidate) => sameMap(MAPS[candidate], map)) ?? first;
}

/** The orientation after `step`, applied to the picture as `current` shows it. */
export function stepOrientation(current: Orientation, step: OrientationStep): Orientation {
  return combineOrientations(current, STEP_ORIENTATIONS[step]);
}

/**
 * The turn and mirroring of `orientation` alone, about the picture's centre: the matrix for CSS
 * `transform` that shows an upright picture in that orientation, at the same scale.
 */
export function turnMatrix(orientation: Orientation): Matrix {
  const map = MAPS[orientation];
  return [map.cx, map.cy, map.rx, map.ry, 0, 0];
}

/** `first` applied, then `second` applied to the result. */
function compose(first: OrientationMap, second: OrientationMap): OrientationMap {
  // dx2 = cx2·dx1 + rx2·dy1 + x02, with dx1, dy1 affine in (c, r).
  return {
    cx: second.cx * first.cx + second.rx * first.cy,
    rx: second.cx * first.rx + second.rx * first.ry,
    x0: second.cx * first.x0 + second.rx * first.y0 + second.x0,
    cy: second.cy * first.cx + second.ry * first.cy,
    ry: second.cy * first.rx + second.ry * first.ry,
    y0: second.cy * first.x0 + second.ry * first.y0 + second.y0,
  };
}

function sameMap(a: OrientationMap, b: OrientationMap): boolean {
  return (
    a.cx === b.cx &&
    a.rx === b.rx &&
    a.x0 === b.x0 &&
    a.cy === b.cy &&
    a.ry === b.ry &&
    a.y0 === b.y0
  );
}
