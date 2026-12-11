import { IBPS_PO_NOTICE } from '../sources';
import type { GuideContentFactory } from '../types';

export const scanSignatureWithPhone: GuideContentFactory = ({ settings }) => ({
  title: 'How to Scan Your Signature With a Phone for a Form',
  description:
    'Sign on white paper, photograph it from straight above in daylight, then clean it up and resize it to the form’s pixels and KB. No scanner needed.',
  h1: 'How to scan your signature with a phone for an online form',
  lastReviewed: '2026-12-11',
  sources: [IBPS_PO_NOTICE.en],
  bodyMarkdown: `You do not need a scanner. Sign on plain white paper with a black pen, take a photo of it from straight above in good light, then let the [signature resizer](/signature-resizer) turn it into a clean file of the exact pixels and KB your form asks for. The photo never leaves your phone.

## What you need {#what-you-need}

- A sheet of plain white paper, without lines.
- A pen with black ink, unless your notice asks for another colour. The IBPS notices, for example, ask for black ink on white paper, and dark ink also stays clear when the signature is made small.
- Daylight from a window, or a bright lamp.

## Sign it {#sign}

Sign the way you always do, in the middle of the page and at your usual size. The signature you upload can be compared with the ones you make later: the IBPS PO/MT-XVI notice, for example, disqualifies a candidate whose signature at the exam does not match the uploaded one, and it does not accept a signature in capital letters.

Sign two or three times on the sheet and use the clearest one.

## Take the photo {#take-photo}

1. Put the paper on a flat table near a window.
2. Hold the phone straight above the paper, level with it, so the signature does not look slanted.
3. Keep the shadow of your hand and phone off the paper, and turn the flash off: it leaves a bright spot.
4. Tap the signature on the screen to focus, then take the photo with some white paper around the signature.

## Clean it up and resize it {#clean-up}

Open the [signature resizer](/signature-resizer) and choose the photo. It finds the ink, makes the paper pure white, cuts away the empty space around the signature and fits it inside the pixels you type, without stretching it.

Type the size from your notice in “${settings.width}”, “${settings.height}”, “${settings.minKb}” and “${settings.maxKb}”. The IBPS PO/MT-XVI notice, for example, asks for 140 × 60 pixels and a file between 10 and 20 KB. Check the preview, then download the JPG.

If parts of the signature disappear, the ink was too light for the tool: open “${settings.advanced}” and type a higher number in “${settings.inkLevel}”. If grey spots or shadows remain, type a lower one.

If the edge of the table or a dark shadow is in the photo, the tool takes it for ink and keeps it in the picture. [Crop the photo](/crop-image) to the paper around the signature first, then choose the cropped photo here.

## A thumb impression or a handwritten declaration {#thumb-and-declaration}

Some forms also ask for a thumb impression or a declaration written by hand. Make them the same way: white paper, good light, a photo from straight above, then the signature resizer with the sizes from your notice.

The IBPS PO/MT-XVI notice, for example, asks for:

| File | Pixels | Size |
| --- | --- | --- |
| Left thumb impression, black or blue ink | 240 × 240 at 200 DPI | 20–50 KB |
| Handwritten declaration, black ink, in English, not in capitals | 800 × 400 at 200 DPI | 50–100 KB |

When the notice gives a DPI, as it does for these two, type it in “${settings.dpi}” under “${settings.advanced}” as well.

## Check it before you upload {#check}

Open the [image size checker](/image-size-checker), choose the file and type the numbers from your notice. It shows the size in KB and exact bytes, the pixels, the DPI and the format, and marks anything that does not match. If the portal still refuses the file, read [why uploads get rejected](/guides/why-form-uploads-get-rejected).
`,
});
