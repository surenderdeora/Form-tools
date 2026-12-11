import { IBPS_PO_NOTICE } from '../sources';
import type { GuideContentFactory } from '../types';

export const passportSizePhotoAtHome: GuideContentFactory = ({ settings }) => ({
  title: 'How to Make a Passport-Size Photo at Home for a Form',
  description:
    'Take the photo against a light wall in daylight, crop it around your head and shoulders, then resize it to the pixels and KB your form asks for.',
  h1: 'How to make a passport-size photo at home for an online form',
  lastReviewed: '2026-12-11',
  sources: [IBPS_PO_NOTICE.en],
  bodyMarkdown: `A phone and a plain wall are enough. Stand against a light-coloured wall facing a window, have someone take the photo at the height of your eyes, then [crop it](/crop-image) around your head and shoulders and let the [photo resizer](/photo-resizer) make the exact pixels and KB your form asks for. The photo stays on your phone the whole time.

## Find what your form asks for {#rules}

Every form sets its own photo rules, in the part of its notice about uploading documents. Look for:

- the size in pixels, or in cm or mm;
- the smallest and the largest file size in KB;
- the file format, usually JPG;
- the colour of the background;
- whether your name and a date must appear under the photo.

The IBPS PO/MT-XVI notice, for example, asks for a recent colour photo of 4.5 cm × 3.5 cm, preferably 200 × 230 pixels, between 20 and 50 KB, against a light-coloured, preferably white, background.

## Take the photo {#take-photo}

1. Stand a step in front of a plain, light-coloured wall, so your shadow does not fall on it.
2. Face a window in daylight, out of direct sun. Soft light from the front falls evenly on your face; direct sunlight makes you squint and casts harsh shadows.
3. Ask someone to hold the phone at the height of your eyes, about a metre away, and to use the back camera, which is usually sharper than the front one.
4. Look straight at the camera with a relaxed face. Take off caps and dark glasses: notices such as IBPS’s do not accept them. If you wear glasses, make sure they show no reflections and your eyes can be seen clearly.
5. Keep the flash off. It casts hard shadows and can turn eyes red.
6. Leave space above your head and below your shoulders, and take a few photos to choose from.

## Crop around your head and shoulders {#crop}

Open [crop image](/crop-image) and choose the clearest photo. Drag the box so that your head and the top of your shoulders fill most of it, with your face in the middle. If the notice gives the size in cm, choose that shape in “${settings.shape}”, such as “${settings.shapes['35x45']}”, so that nothing is cut off later. Then download the cropped photo.

## Make the exact pixels and KB {#resize}

Open the [photo resizer](/photo-resizer) and choose the cropped photo. Type the size from your notice in “${settings.width}” and “${settings.height}”, and the size range in “${settings.minKb}” and “${settings.maxKb}”. If the notice gives the size only in cm or mm, choose that unit in “${settings.unit}” and type the DPI the notice states; [KB, pixels and DPI explained](/guides/kb-pixels-and-dpi#cm-to-pixels) shows how the tool works out the pixels.

The result shows the size in KB and pixels, with a green line when the photo meets every number you typed. Download it, and keep the original photo too: if a portal refuses the file, start again from the original, not from the small copy.

## If the form wants your name and a date on the photo {#name-date}

Some forms ask for your name and a date, such as the day the photo was taken, printed under the photo. Add them only when your notice asks for them. Then use [add name and date on photo](/add-name-date-on-photo) instead of the photo resizer: it adds a white strip with the name and the date, and makes the whole picture, strip included, at the pixels and KB you type.

## Check the photo before you upload {#check}

Open the [image size checker](/image-size-checker), choose the photo and type the numbers from your notice. It shows the KB, the exact bytes, the pixels, the DPI and the format, and marks anything that does not match.

Some forms also ask you to take a live photo with a webcam or your phone while you apply, as the IBPS form does. Take it in the same place, against the same wall. If a photo is still refused, read [why uploads get rejected](/guides/why-form-uploads-get-rejected).
`,
});
