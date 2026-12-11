import { IBPS_PO_NOTICE } from '../sources';
import type { GuideContentFactory } from '../types';

export const kbPixelsAndDpi: GuideContentFactory = ({ settings }) => ({
  title: 'KB vs Pixels vs DPI: What Online Forms Ask For',
  description:
    'Pixels are a picture’s width and height, KB is the file’s size and DPI is a printing note. What each means for a form, and how to turn cm into pixels.',
  h1: 'KB, pixels and DPI: what an online form is asking for',
  lastReviewed: '2026-12-11',
  sources: [IBPS_PO_NOTICE.en],
  bodyMarkdown: `A form that asks for “a photo of 200 × 230 pixels, between 20 and 50 KB” is checking two different things. Pixels are the picture’s width and height; KB is how much space the file takes. DPI, a third number some forms mention, is a note inside the file about printing. Each one is set on its own, so check all three.

## Pixels: the width and height of the picture {#pixels}

A digital picture is a grid of tiny coloured squares called pixels. “200 × 230 pixels” means 200 across and 230 down, always in that order: width first, then height.

The pixels decide the picture’s shape and how much detail it can hold. 200 × 230 is a little taller than it is wide, the shape of a passport-style photo. A picture of another shape gets squeezed when it is forced into those pixels, so crop it to the right shape first.

## KB: how big the file is {#kb}

KB (kilobytes) measures the file, not the picture. 1 KB is 1000 bytes, though many computers and portals count 1024 bytes instead. 1 MB is 1000 KB, or 1024 KB counted the other way.

A file gets bigger with:

- more pixels;
- more detail, such as a busy background;
- a higher JPG quality.

So two photos with the same pixels can have very different sizes in KB. To land inside a KB range, the tools on this site lower the JPG quality only as far as the picture stays clear, then make the picture smaller in pixels, unless you asked for exact pixels.

Because portals count KB in two ways, the tools keep your file under the largest size counted with 1000 bytes and over the smallest size counted with 1024 bytes, and show the exact number of bytes. The file then passes both ways.

## DPI: a printing note inside the file {#dpi}

DPI (dots per inch) is a number saved inside a JPG or PNG file. It tells a printer how many pixels to put in each inch of paper. It does not change the pixels, and changing it changes the file by only a few bytes.

A picture of 600 × 600 pixels prints 2 inches wide at 300 DPI, or 3 inches wide at 200 DPI. It is the same picture either way.

Some notices still give a DPI. IBPS notices, for example, ask for the left thumb impression as 240 × 240 pixels at 200 DPI. A portal that checks the DPI reads that number, so set it in the “${settings.dpi}” field of the resizers, or with [change image DPI](/change-image-dpi), which rewrites the number without touching the picture.

## From cm or mm to pixels {#cm-to-pixels}

A file has no size in centimetres until it is printed, so a size in cm or mm needs a DPI before it can become pixels:

**pixels = size in cm ÷ 2.54 × DPI**

There are 2.54 cm in an inch. For millimetres, divide by 25.4 instead.

| Printed size | DPI | Pixels |
| --- | --- | --- |
| 3.5 × 4.5 cm | 200 | 276 × 354 |
| 3 × 3 cm | 200 | 236 × 236 |
| 2 × 2 inches | 300 | 600 × 600 |

When a notice gives both, such as “4.5 cm × 3.5 cm” and “200 × 230 pixels”, make the pixels: they are what the portal can measure in the file. When it gives only cm or mm, choose that unit in the “${settings.unit}” field of the tools and type the DPI the notice states; the tools work out the pixels.

## What to fix first {#order}

Work in this order, because a later step can undo an earlier one:

1. **Format:** make the file a JPG if the form asks for JPG, with the [image converter](/image-converter).
2. **Shape:** [crop the picture](/crop-image) to the shape of the size asked for.
3. **Pixels and KB together:** the [photo resizer](/photo-resizer) and [resize image to KB](/resize-image-to-kb) make both in one step.
4. **DPI**, only if the notice gives one.

Before you upload, open the [image size checker](/image-size-checker) to see all four at once. For the other reasons portals refuse files, read [why uploads get rejected](/guides/why-form-uploads-get-rejected).
`,
});
