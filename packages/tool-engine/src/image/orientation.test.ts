import { describe, expect, it } from 'vitest';
import {
  canvasMatrix,
  combineOrientations,
  isOrientation,
  ORIENTATIONS,
  orientedSize,
  pdfMatrix,
  stepOrientation,
  swapsAxes,
  transformPoint,
  turnMatrix,
  type Orientation,
  type OrientationStep,
} from './orientation';

/**
 * Where stored pixel (sx, sy) appears, written out from the Exif definitions independently of the
 * table in orientation.ts ("row 0 is the visual right-hand side", and so on).
 */
function exifReference(
  orientation: Orientation,
  sx: number,
  sy: number,
  stored: { width: number; height: number },
): readonly [number, number] {
  const width = orientation >= 5 ? stored.height : stored.width;
  const height = orientation >= 5 ? stored.width : stored.height;
  switch (orientation) {
    case 1:
      return [sx, sy];
    case 2:
      return [width - 1 - sx, sy];
    case 3:
      return [width - 1 - sx, height - 1 - sy];
    case 4:
      return [sx, height - 1 - sy];
    case 5:
      return [sy, sx];
    case 6:
      return [width - 1 - sy, sx];
    case 7:
      return [width - 1 - sy, height - 1 - sx];
    case 8:
      return [sy, height - 1 - sx];
  }
}

describe('orientation', () => {
  const stored = { width: 6, height: 4 };

  it('knows the valid values and which of them turn the image sideways', () => {
    expect(ORIENTATIONS.filter((orientation) => isOrientation(orientation))).toHaveLength(8);
    expect(isOrientation(0)).toBe(false);
    expect(isOrientation(9)).toBe(false);
    expect(ORIENTATIONS.filter(swapsAxes)).toEqual([5, 6, 7, 8]);
    expect(orientedSize(stored, 6)).toEqual({ width: 4, height: 6 });
    expect(orientedSize(stored, 3)).toBe(stored);
  });

  it.each(ORIENTATIONS)('canvas transform %i puts every pixel where Exif says', (orientation) => {
    const displayed = orientedSize(stored, orientation);
    const matrix = canvasMatrix(orientation, stored, displayed);
    for (let sy = 0; sy < stored.height; sy += 1) {
      for (let sx = 0; sx < stored.width; sx += 1) {
        // Pixel centres map to pixel centres.
        const [x, y] = transformPoint(matrix, sx + 0.5, sy + 0.5);
        const [ex, ey] = exifReference(orientation, sx, sy, stored);
        expect([x - 0.5, y - 0.5]).toEqual([ex, ey]);
      }
    }
  });

  it('scales while it turns', () => {
    const matrix = canvasMatrix(6, { width: 400, height: 300 }, { width: 150, height: 200 });
    expect(transformPoint(matrix, 0, 0)).toEqual([150, 0]);
    expect(transformPoint(matrix, 400, 300)).toEqual([0, 200]);
  });

  it.each(ORIENTATIONS)(
    'PDF matrix %i paints the stored top-left corner where Exif says',
    (orientation) => {
      const rect = { x: 10, y: 20, width: 300, height: 200 };
      const matrix = pdfMatrix(orientation, rect);
      // Image space: (0, 1) is the first stored pixel; PDF y grows upwards.
      const [x, y] = transformPoint(matrix, 0, 1);
      const [ex, ey] = exifReference(orientation, 0, 0, { width: 2, height: 2 });
      expect([x, y]).toEqual([rect.x + ex * rect.width, rect.y + rect.height - ey * rect.height]);
      // The whole unit square lands exactly on the rectangle.
      const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([u = 0, v = 0]) => transformPoint(matrix, u, v));
      expect(Math.min(...corners.map(([cx]) => cx))).toBeCloseTo(rect.x);
      expect(Math.max(...corners.map(([cx]) => cx))).toBeCloseTo(rect.x + rect.width);
      expect(Math.min(...corners.map(([, cy]) => cy))).toBeCloseTo(rect.y);
      expect(Math.max(...corners.map(([, cy]) => cy))).toBeCloseTo(rect.y + rect.height);
    },
  );

  it.each(ORIENTATIONS)('combines orientation %i with each other one', (first) => {
    for (const second of ORIENTATIONS) {
      const combined = combineOrientations(first, second);
      const between = orientedSize(stored, first);
      for (let sy = 0; sy < stored.height; sy += 1) {
        for (let sx = 0; sx < stored.width; sx += 1) {
          const [bx, by] = exifReference(first, sx, sy, stored);
          expect(exifReference(combined, sx, sy, stored)).toEqual(
            exifReference(second, bx, by, between),
          );
        }
      }
    }
  });

  it('turns and mirrors the picture as it is shown', () => {
    const after = (...steps: readonly OrientationStep[]): Orientation =>
      steps.reduce<Orientation>(stepOrientation, 1);
    expect(after('turnRight')).toBe(6);
    expect(after('turnRight', 'turnRight')).toBe(3);
    expect(after('turnLeft')).toBe(8);
    expect(after('turnRight', 'turnRight', 'turnRight', 'turnRight')).toBe(1);
    expect(after('turnLeft', 'turnRight')).toBe(1);
    expect(after('mirror')).toBe(2);
    expect(after('flip')).toBe(4);
    expect(after('mirror', 'mirror')).toBe(1);
    expect(after('mirror', 'flip')).toBe(3);
    // Turned right and then mirrored, the stored top row ends up as the left column.
    expect(after('turnRight', 'mirror')).toBe(5);
    // Mirrored and then turned right, it ends up as the right column.
    expect(after('mirror', 'turnRight')).toBe(7);
    expect(after('turnRight', 'flip')).toBe(7);
    // A step undoes itself or its opposite from any orientation.
    for (const orientation of ORIENTATIONS) {
      expect(stepOrientation(stepOrientation(orientation, 'turnRight'), 'turnLeft')).toBe(
        orientation,
      );
      expect(stepOrientation(stepOrientation(orientation, 'mirror'), 'mirror')).toBe(orientation);
      expect(stepOrientation(stepOrientation(orientation, 'flip'), 'flip')).toBe(orientation);
    }
  });

  it.each(ORIENTATIONS)('CSS matrix %i turns pixels about the centre', (orientation) => {
    const matrix = turnMatrix(orientation);
    const displayed = orientedSize(stored, orientation);
    for (let sy = 0; sy < stored.height; sy += 1) {
      for (let sx = 0; sx < stored.width; sx += 1) {
        const [x, y] = transformPoint(
          matrix,
          sx + 0.5 - stored.width / 2,
          sy + 0.5 - stored.height / 2,
        );
        expect([x + displayed.width / 2 - 0.5, y + displayed.height / 2 - 0.5]).toEqual(
          exifReference(orientation, sx, sy, stored),
        );
      }
    }
  });
});
