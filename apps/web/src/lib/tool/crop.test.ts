import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CROP_ASPECTS, getTool } from '@formtools/shared/tools';
import type { Rect } from '@formtools/tool-engine/image/geometry';
import { ORIENTATION_STEPS, type Size } from '@formtools/tool-engine/image/orientation';
import {
  aspectRatio,
  BOX_FIELDS,
  BOX_HANDLES,
  boxFieldRange,
  cropDefaults,
  cropJob,
  cropKey,
  largestBox,
  movedBox,
  planCrop,
  readBoxField,
  reshapedView,
  resizedBox,
  startView,
  stepView,
  turnedSize,
  withBoxField,
  type CropDefaults,
  type CropView,
} from './crop';

function toolDefaults(): CropDefaults {
  const { defaults } = getTool('crop-image');
  if (defaults.engine !== 'image-crop') throw new Error('The crop tool has another engine');
  return defaults;
}

const DEFAULTS = cropDefaults(toolDefaults());
const PHOTO = { width: 1200, height: 900 };

/** Inside the picture, in whole pixels, at least one pixel a side. */
function isInside(box: Rect, picture: Size): boolean {
  return (
    [box.x, box.y, box.width, box.height].every(Number.isInteger) &&
    box.width >= 1 &&
    box.height >= 1 &&
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.width <= picture.width &&
    box.y + box.height <= picture.height
  );
}

/** Large enough that neither side is rounded up to the single pixel a box keeps at least. */
function isRoundable(box: Rect, ratio: number): boolean {
  return box.width / ratio >= 1 && box.height * ratio >= 1;
}

/** One side within rounding of the other side and the ratio: the shape in whole pixels. */
function hasShape(box: Rect, ratio: number): boolean {
  return (
    Math.abs(box.height - box.width / ratio) <= 0.5 ||
    Math.abs(box.width - box.height * ratio) <= 0.5
  );
}

const pictures = fc.record({
  width: fc.integer({ min: 1, max: 5000 }),
  height: fc.integer({ min: 1, max: 5000 }),
});

/** A picture and a box inside it. */
const boxedPictures = pictures.chain((picture) =>
  fc
    .record({
      x: fc.integer({ min: 0, max: picture.width - 1 }),
      y: fc.integer({ min: 0, max: picture.height - 1 }),
    })
    .chain(({ x, y }) =>
      fc.record({
        picture: fc.constant(picture),
        box: fc.record({
          x: fc.constant(x),
          y: fc.constant(y),
          width: fc.integer({ min: 1, max: picture.width - x }),
          height: fc.integer({ min: 1, max: picture.height - y }),
        }),
      }),
    ),
);

/** A picture and a box of one of the shapes, as the tool makes them. */
const shapedPictures = fc
  .record({
    picture: pictures,
    aspect: fc.constantFrom(...CROP_ASPECTS.filter((aspect) => aspect !== 'free')),
  })
  .map(({ picture, aspect }) => {
    const ratio = aspectRatio(aspect) ?? 1;
    return { picture, ratio, box: largestBox(picture, ratio) };
  });

const drags = fc.record({
  dx: fc.double({ min: -6000, max: 6000, noNaN: true }),
  dy: fc.double({ min: -6000, max: 6000, noNaN: true }),
});

describe('the crop tool’s settings', () => {
  it('starts with a free box, saved as JPG at the tool’s quality', () => {
    expect(DEFAULTS).toEqual({ aspect: 'free', format: 'jpeg', quality: '90' });
  });

  it('cuts the box out at its own pixels, writing the format like the converter', () => {
    const plan = planCrop(DEFAULTS);
    if (!plan.ok) throw new Error('The defaults have a problem');
    expect(plan.job).toMatchObject({
      crop: null,
      width: null,
      height: null,
      format: 'jpeg',
      range: null,
      quality: 0.9,
      lockDimensions: true,
      allowUpscale: false,
      dpi: null,
      background: 'keep',
    });
    const view = startView(PHOTO, null);
    expect(cropJob(plan.job, view)).toEqual({ ...plan.job, crop: view.box });
    expect(planCrop({ ...DEFAULTS, format: 'png', quality: '' })).toMatchObject({ ok: true });
  });

  it('names a quality that cannot be used', () => {
    expect(planCrop({ ...DEFAULTS, quality: '0' })).toEqual({
      ok: false,
      problems: { quality: { kind: 'range', min: 1, max: 100, whole: true } },
    });
    expect(planCrop({ ...DEFAULTS, quality: '' })).toEqual({
      ok: false,
      problems: { quality: { kind: 'required' } },
    });
  });

  it('knows the width and height of every shape', () => {
    expect(CROP_ASPECTS.map(aspectRatio)).toEqual([null, 1, 3 / 4, 4 / 3, 35 / 45, 16 / 9]);
  });
});

describe('the box', () => {
  it('starts as the whole photo, or the largest box of the shape in its middle', () => {
    expect(largestBox(PHOTO, null)).toEqual({ x: 0, y: 0, ...PHOTO });
    expect(largestBox(PHOTO, 1)).toEqual({ x: 150, y: 0, width: 900, height: 900 });
    expect(largestBox(PHOTO, 3 / 4)).toEqual({ x: 262, y: 0, width: 675, height: 900 });
    expect(largestBox(PHOTO, 16 / 9)).toEqual({ x: 0, y: 112, width: 1200, height: 675 });
    expect(largestBox({ width: 1, height: 1 }, 16 / 9)).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
  });

  it('fits the largest box of each shape inside any picture', () => {
    fc.assert(
      fc.property(pictures, fc.constantFrom(...CROP_ASPECTS), (picture, aspect) => {
        const ratio = aspectRatio(aspect);
        const box = largestBox(picture, ratio);
        expect(isInside(box, picture)).toBe(true);
        if (ratio === null) expect(box).toEqual({ x: 0, y: 0, ...picture });
        // One side spans the picture, the other follows the shape.
        else expect(box.width === picture.width || box.height === picture.height).toBe(true);
        if (ratio !== null && isRoundable(box, ratio)) expect(hasShape(box, ratio)).toBe(true);
      }),
    );
  });

  it('moves in whole pixels and stops at the edges', () => {
    const box = { x: 100, y: 100, width: 400, height: 300 };
    expect(movedBox(box, 10.4, -20.6, PHOTO)).toEqual({ ...box, x: 110, y: 79 });
    expect(movedBox(box, -500, 5000, PHOTO)).toEqual({ ...box, x: 0, y: 600 });
    fc.assert(
      fc.property(boxedPictures, drags, ({ picture, box: start }, { dx, dy }) => {
        const moved = movedBox(start, dx, dy, picture);
        expect(isInside(moved, picture)).toBe(true);
        expect([moved.width, moved.height]).toEqual([start.width, start.height]);
      }),
    );
  });

  it('grows and shrinks a free box by the sides that are held', () => {
    const box = { x: 100, y: 100, width: 400, height: 300 };
    expect(resizedBox(box, 'e', { dx: 50, dy: 80 }, PHOTO, null, 20)).toEqual({
      ...box,
      width: 450,
    });
    expect(resizedBox(box, 'nw', { dx: -150, dy: -150 }, PHOTO, null, 20)).toEqual({
      x: 0,
      y: 0,
      width: 500,
      height: 400,
    });
    // Never smaller than the minimum, and never past the far side.
    expect(resizedBox(box, 'w', { dx: 1000, dy: 0 }, PHOTO, null, 20)).toEqual({
      ...box,
      x: 480,
      width: 20,
    });
    expect(resizedBox(box, 's', { dx: 0, dy: -1000 }, PHOTO, null, 20)).toEqual({
      ...box,
      height: 20,
    });
  });

  it('keeps any free box inside the picture, moving only the sides that are held', () => {
    fc.assert(
      fc.property(
        boxedPictures,
        fc.constantFrom(...BOX_HANDLES),
        drags,
        fc.integer({ min: 1, max: 100 }),
        ({ picture, box: start }, handle, drag, min) => {
          const resized = resizedBox(start, handle, drag, picture, null, min);
          expect(isInside(resized, picture)).toBe(true);
          const right = (box: Rect): number => box.x + box.width;
          const bottom = (box: Rect): number => box.y + box.height;
          if (!handle.includes('w')) expect(resized.x).toBe(start.x);
          if (!handle.includes('e')) expect(right(resized)).toBe(right(start));
          if (!handle.includes('n')) expect(resized.y).toBe(start.y);
          if (!handle.includes('s')) expect(bottom(resized)).toBe(bottom(start));
        },
      ),
    );
  });

  it('keeps the shape when a corner is dragged, following the larger movement', () => {
    const square = { x: 300, y: 200, width: 400, height: 400 };
    // Dragged right only: the box grows from its top-left corner.
    expect(resizedBox(square, 'se', { dx: 100, dy: 0 }, PHOTO, 1, 20)).toEqual({
      ...square,
      width: 500,
      height: 500,
    });
    // Dragged up and a little left: the top-left corner moves, the bottom-right stays.
    expect(resizedBox(square, 'nw', { dx: -20, dy: -150 }, PHOTO, 1, 20)).toEqual({
      x: 150,
      y: 50,
      width: 550,
      height: 550,
    });
    // Stopped by the picture's bottom edge, still square.
    expect(resizedBox(square, 'se', { dx: 900, dy: 900 }, PHOTO, 1, 20)).toEqual({
      ...square,
      width: 700,
      height: 700,
    });
  });

  it('grows a shaped box held by a side evenly around its middle', () => {
    const portrait = { x: 300, y: 200, width: 300, height: 400 };
    expect(resizedBox(portrait, 'e', { dx: 60, dy: 999 }, PHOTO, 3 / 4, 20)).toEqual({
      x: 300,
      y: 160,
      width: 360,
      height: 480,
    });
    expect(resizedBox(portrait, 'n', { dx: 0, dy: -80 }, PHOTO, 3 / 4, 20)).toEqual({
      x: 270,
      y: 120,
      width: 360,
      height: 480,
    });
    // Stopped by the bottom edge, still centred across.
    expect(resizedBox(portrait, 's', { dx: 0, dy: 2000 }, PHOTO, 3 / 4, 20)).toEqual({
      x: 188,
      y: 200,
      width: 525,
      height: 700,
    });
    // Against the left edge it grows to the right only, to stay inside.
    const atEdge = { x: 0, y: 200, width: 300, height: 400 };
    expect(resizedBox(atEdge, 's', { dx: 0, dy: 200 }, PHOTO, 3 / 4, 20)).toEqual({
      x: 0,
      y: 200,
      width: 450,
      height: 600,
    });
  });

  it('keeps any shaped box inside the picture and of its shape', () => {
    fc.assert(
      fc.property(
        shapedPictures,
        fc.constantFrom(...BOX_HANDLES),
        drags,
        fc.integer({ min: 1, max: 100 }),
        ({ picture, ratio, box: start }, handle, drag, min) => {
          const resized = resizedBox(start, handle, drag, picture, ratio, min);
          expect(isInside(resized, picture)).toBe(true);
          if (isRoundable(resized, ratio)) expect(hasShape(resized, ratio)).toBe(true);
          // A corner's opposite corner stays where it was.
          if (handle.length === 2) {
            const fixedX = handle.includes('e') ? start.x : start.x + start.width;
            const fixedY = handle.includes('s') ? start.y : start.y + start.height;
            expect(handle.includes('e') ? resized.x : resized.x + resized.width).toBe(fixedX);
            expect(handle.includes('s') ? resized.y : resized.y + resized.height).toBe(fixedY);
          }
        },
      ),
    );
  });
});

describe('typing the box', () => {
  const box = { x: 100, y: 100, width: 400, height: 300 };

  it('takes sizes up to the picture’s and positions inside it', () => {
    expect(BOX_FIELDS.map((field) => boxFieldRange(box, PHOTO, null, field))).toEqual([
      { min: 1, max: 1200 },
      { min: 1, max: 900 },
      { min: 0, max: 800 },
      { min: 0, max: 600 },
    ]);
    // A 3:4 box is at most as wide as 3 quarters of the photo's height.
    expect(boxFieldRange(box, PHOTO, 3 / 4, 'width')).toEqual({ min: 1, max: 675 });
    expect(boxFieldRange(box, PHOTO, 3 / 4, 'height')).toEqual({ min: 1, max: 900 });
  });

  it('moves a box back inside when a typed size would reach past the edge', () => {
    expect(withBoxField(box, PHOTO, null, 'width', 1150)).toEqual({ ...box, x: 50, width: 1150 });
    expect(withBoxField(box, PHOTO, null, 'height', 200)).toEqual({ ...box, height: 200 });
    expect(withBoxField(box, PHOTO, null, 'x', 800)).toEqual({ ...box, x: 800 });
    expect(withBoxField(box, PHOTO, null, 'y', 0)).toEqual({ ...box, y: 0 });
  });

  it('changes the other side of a shaped box with the one typed', () => {
    const square = { x: 100, y: 100, width: 400, height: 400 };
    expect(withBoxField(square, PHOTO, 1, 'width', 850)).toEqual({
      x: 100,
      y: 50,
      width: 850,
      height: 850,
    });
    expect(withBoxField(square, PHOTO, 1, 'height', 300)).toEqual({
      ...square,
      width: 300,
      height: 300,
    });
  });

  it('keeps every typed value in range inside the picture', () => {
    fc.assert(
      fc.property(
        boxedPictures,
        fc.constantFrom(...BOX_FIELDS),
        fc.double({ min: 0, max: 1, noNaN: true }),
        ({ picture, box: start }, field, share) => {
          const range = boxFieldRange(start, picture, null, field);
          const value = Math.round(range.min + share * (range.max - range.min));
          const changed = withBoxField(start, picture, null, field, value);
          expect(isInside(changed, picture)).toBe(true);
          expect(changed[field]).toBe(value);
        },
      ),
    );
  });

  it('reads whole numbers in range and says what fits otherwise', () => {
    const range = { min: 1, max: 1200 };
    expect(readBoxField(' 600 ', range)).toEqual({ ok: true, value: 600 });
    expect(readBoxField('', range)).toEqual({ ok: false, problem: { kind: 'required' } });
    const outside = { ok: false, problem: { kind: 'range', min: 1, max: 1200, whole: true } };
    expect(readBoxField('0', range)).toEqual(outside);
    expect(readBoxField('1300', range)).toEqual(outside);
    expect(readBoxField('12.5', range)).toEqual(outside);
    expect(readBoxField('abc', range)).toEqual(outside);
  });
});

describe('turning the photo', () => {
  const view: CropView = {
    upright: PHOTO,
    turn: 1,
    box: { x: 100, y: 50, width: 400, height: 300 },
  };

  it('starts upright with the largest box of the shape', () => {
    expect(startView(PHOTO, null)).toEqual({
      upright: PHOTO,
      turn: 1,
      box: { x: 0, y: 0, ...PHOTO },
    });
    expect(startView(PHOTO, aspectRatio('1x1')).box).toEqual({
      x: 150,
      y: 0,
      width: 900,
      height: 900,
    });
  });

  it('takes a free box along when the photo turns or mirrors', () => {
    const right = stepView(view, 'turnRight', null);
    expect(right).toEqual({
      upright: PHOTO,
      turn: 6,
      box: { x: 550, y: 100, width: 300, height: 400 },
    });
    expect(turnedSize(right)).toEqual({ width: 900, height: 1200 });
    expect(stepView(right, 'turnLeft', null)).toEqual(view);
    expect(stepView(view, 'turnLeft', null).box).toEqual({
      x: 50,
      y: 700,
      width: 300,
      height: 400,
    });
    expect(stepView(view, 'mirror', null)).toEqual({
      ...view,
      turn: 2,
      box: { ...view.box, x: 700 },
    });
    expect(stepView(view, 'flip', null)).toEqual({
      ...view,
      turn: 4,
      box: { ...view.box, y: 550 },
    });
  });

  it('gives a shaped box its largest size again after a quarter turn', () => {
    const portrait = startView(PHOTO, aspectRatio('3x4'));
    expect(stepView(portrait, 'turnRight', aspectRatio('3x4')).box).toEqual({
      x: 0,
      y: 0,
      width: 900,
      height: 1200,
    });
    // Mirrored, it keeps its size and shows the same part of the photo.
    expect(stepView(portrait, 'mirror', aspectRatio('3x4')).box).toEqual({
      ...portrait.box,
      x: 263,
    });
  });

  it('keeps any box inside the photo whatever the turns', () => {
    fc.assert(
      fc.property(
        boxedPictures,
        fc.array(fc.constantFrom(...ORIENTATION_STEPS), { maxLength: 8 }),
        fc.constantFrom(...CROP_ASPECTS),
        ({ picture, box }, steps, aspect) => {
          const start = reshapedView({ upright: picture, turn: 1, box }, aspectRatio(aspect));
          const end = steps.reduce(
            (current, step) => stepView(current, step, aspectRatio(aspect)),
            start,
          );
          expect(isInside(end.box, turnedSize(end))).toBe(true);
          if (aspect === 'free')
            expect(end.box.width * end.box.height).toBe(box.width * box.height);
        },
      ),
    );
  });

  it('reshapes a box to the largest of a new shape, and leaves it alone when free', () => {
    expect(reshapedView(view, aspectRatio('16x9')).box).toEqual({
      x: 0,
      y: 112,
      width: 1200,
      height: 675,
    });
    expect(reshapedView(view, null)).toBe(view);
  });

  it('names the settings, the turn and the box in the queue key', () => {
    expect(cropKey('aspect=free', view)).toBe('aspect=free&turn=1&box=100,50,400,300');
    expect(cropKey('aspect=free', stepView(view, 'mirror', null))).toBe(
      'aspect=free&turn=2&box=700,50,400,300',
    );
  });
});
