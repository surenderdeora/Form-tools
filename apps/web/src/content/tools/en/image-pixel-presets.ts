/**
 * Pixel preset pages (AGENTS.md §5, at most three): the photo resizer or the signature resizer at
 * one exact size. The copy explains the size itself (shape, arithmetic such as 2 inches × 300 DPI)
 * and never says which exam or country asks for it, because only a published preset with an
 * official source may state that.
 */
import type { ToolContent } from '../types';

export const resizeImageTo200x230Pixels: ToolContent = ({ settings }) => ({
  h1: 'Resize photo to 200 × 230 pixels',
  title: 'Resize Photo to 200 × 230 Pixels for Online Forms',
  description:
    'Make a photo exactly 200 pixels wide and 230 pixels high, inside the KB limit your form sets. Free, private, and checked to the pixel.',
  answer:
    'Choose your photo and download a JPG of exactly 200 × 230 pixels, at most 50 KB unless you type the limits of your form.',
  intro:
    'A photo of 200 × 230 pixels is small and upright: a little taller than it is wide. At that size a face must fill most of the picture to stay clear. The tool crops a photo of another shape from the middle to fill 200 × 230, keeps exactly those pixels, and changes only the JPG quality to meet the KB limit.',
  howTo: [
    'Choose a recent, sharp photo of your face against a plain, light background, or drop it on the box above.',
    `“${settings.width}” and “${settings.height}” are already 200 and 230. Type the KB limits from your form in “${settings.maxKb}” and “${settings.minKb}”.`,
    'If your head is not in the middle of the photo, crop it first with the crop image tool, so the right part fills the 200 × 230.',
    'Check the green line under the result, then download the JPG.',
  ],
  whyFail: [
    {
      problem: 'The portal says the photo is too small in KB.',
      fix: `A photo of so few pixels takes little space even at a high quality. Type the form’s smallest size in “${settings.minKb}”: the tool raises the quality and, if that is not enough, adds filler data that does not change the picture.`,
    },
    {
      problem: 'The face is cut off or looks too small.',
      fix: 'The tool fills 200 × 230 from the middle of your photo. Crop the photo around your head and shoulders with the crop image tool first, then choose the cropped photo here.',
    },
    {
      problem: 'The form gives the photo size in cm, not in pixels.',
      fix: `Then choose centimetres in “${settings.unit}”, type the size and the DPI the form states, and the tool works out the pixels. A size in cm is not the same as 200 × 230 pixels.`,
    },
    {
      problem: 'The portal rejects the photo as blurry.',
      fix: 'Start from the original photo from the camera, not a copy sent through a chat app, which has already lost detail. A sharp photo stays clear even at 200 × 230.',
    },
  ],
  faqs: [
    {
      question: 'Is 200 × 230 the width or the height first?',
      answer:
        'The width comes first: the photo is 200 pixels wide and 230 pixels high, so it stands upright. The download name uses the same order, such as photo-resizer-200x230-24kb.jpg.',
    },
    {
      question: 'Why does the page start at 50 KB?',
      answer:
        'It is where the photo resizer starts, not a rule of any form. Type the limits your form gives; the photo keeps its 200 × 230 pixels whatever they are.',
    },
    {
      question: 'What DPI should a 200 × 230 photo have?',
      answer: `The pixels decide how large the photo is; the DPI is only a note in the file about how large to print it. If your form asks for a DPI, type it in “${settings.dpi}” under “${settings.advanced}”, and it is written into the file without changing the pixels.`,
    },
    {
      question: 'Can I keep my whole photo without cropping?',
      answer: `Yes. Under “${settings.advanced}”, set “${settings.fit}” to “${settings.fits.contain}”. The whole photo then fits inside 200 × 230, with white space where the shapes differ.`,
    },
    {
      question: 'Is my photo uploaded?',
      answer:
        'No. It is resized by your browser on your own device and never sent anywhere, so nobody else sees it.',
    },
  ],
  sources: [],
});

export const resizeImageTo140x60Pixels: ToolContent = ({ settings }) => ({
  h1: 'Resize signature to 140 × 60 pixels',
  title: 'Resize Signature to 140 × 60 Pixels, White Background',
  description:
    'Turn a photo of your signature into a clean 140 × 60 pixel JPG: white paper, dark ink, trimmed and centred. Free, and it never leaves your device.',
  answer:
    'Choose a photo of your signature and download a 140 × 60 pixel JPG with the paper made white and the ink centred, at most 20 KB.',
  intro:
    'A box of 140 × 60 pixels is wide and low, a little more than twice as wide as it is high. The tool finds the ink, turns the paper pure white, trims the empty space and fits the signature inside the box with a thin white margin. A long signature therefore gets small, so signing a little more compactly keeps the strokes clear.',
  howTo: [
    'Sign on plain white paper with a black or dark blue pen, and photograph the signature from straight above in good light.',
    'Choose the photo, or drop it on the box above.',
    `“${settings.width}” and “${settings.height}” are already 140 and 60, and “${settings.maxKb}” is 20. Change the KB limits if your form gives others.`,
    'Check in the preview that the strokes look solid, then download the JPG.',
  ],
  whyFail: [
    {
      problem: 'The strokes look faint or broken.',
      fix: `Sign again with a darker pen and press firmly. You can also raise “${settings.inkLevel}” under “${settings.advanced}”, which keeps lighter strokes.`,
    },
    {
      problem: 'Dots or shadows show around the signature.',
      fix: `Photograph the paper in even light, without the shadow of your hand or phone. Lowering “${settings.inkLevel}” keeps only the darkest ink.`,
    },
    {
      problem: 'The tool says it found no signature.',
      fix: 'It needs dark ink on light paper. Take the photo again closer, in good light, with the signature filling most of the picture.',
    },
    {
      problem: 'The portal says the signature is too small in KB.',
      fix: `A clean signature on white takes very little space. Type the minimum in “${settings.minKb}”: the tool raises the quality, and only if that is not enough adds data that does not change the picture.`,
    },
  ],
  faqs: [
    {
      question: 'Will my signature be stretched to fill 140 × 60?',
      answer:
        'No. It keeps its shape and is centred in the box, with white space where the shapes differ. Nothing is stretched or cut off.',
    },
    {
      question: 'Can I change the space around the signature?',
      answer: `Yes. “${settings.padding}” under “${settings.advanced}” sets the white space between the ink and the edges, in pixels.`,
    },
    {
      question: 'Does blue ink stay blue?',
      answer:
        'Yes. The ink keeps its colour, made darker so it shows clearly, and the paper around it becomes pure white.',
    },
    {
      question: 'Can I use a signature drawn on a phone screen?',
      answer:
        'Yes. A PNG with a transparent or white background works well: the background becomes white and the strokes stay as they are.',
    },
    {
      question: 'Is my signature sent anywhere?',
      answer:
        'No. Your browser cleans and resizes it on your own device, so your signature never leaves it.',
    },
  ],
  sources: [],
});

export const resizeImageTo600x600Pixels: ToolContent = ({ settings }) => ({
  h1: 'Resize photo to 600 × 600 pixels',
  title: 'Resize Photo to 600 × 600 Pixels (2 × 2 in at 300 DPI)',
  description:
    'Make a square photo of exactly 600 × 600 pixels, which is 2 × 2 inches at 300 DPI, inside the KB limit you set. Free, and the photo stays private.',
  answer:
    'Choose your photo and download a square JPG of exactly 600 × 600 pixels; set the KB limit and the DPI your application asks for.',
  intro:
    'Six hundred by six hundred pixels is a square photo. It is also what 2 × 2 inches comes to at 300 DPI, because 2 × 300 = 600. This page makes the size exact. It does not check the background, the size of the head or other photo rules, so read the official photo instructions of your application as well.',
  howTo: [
    'Choose a sharp photo with your head in the middle, or drop it on the box above.',
    `“${settings.width}” and “${settings.height}” are already 600. Type the KB limits your application gives in “${settings.maxKb}” and “${settings.minKb}”.`,
    `If the application asks for 300 DPI, type 300 in “${settings.dpi}” under “${settings.advanced}”.`,
    'Check the green line under the result, then download the square JPG.',
  ],
  whyFail: [
    {
      problem: 'The top of the head or the chin is cut off.',
      fix: 'A tall photo is cropped to a square from its middle. Crop it yourself first with the crop image tool, using the square shape, so your whole head stays in the picture.',
    },
    {
      problem: 'The application says the photo must be larger in KB.',
      fix: `The page starts at 50 KB at most. Type your application’s limits in “${settings.maxKb}” and “${settings.minKb}”; the photo keeps its 600 × 600 pixels.`,
    },
    {
      problem: 'The photo is rejected for its background or lighting.',
      fix: 'This tool changes only the size, the format and the DPI. Take the photo again against the background the instructions describe, in even light.',
    },
  ],
  faqs: [
    {
      question: 'Is 600 × 600 pixels the same as 2 × 2 inches?',
      answer:
        'Only at 300 DPI: 2 inches × 300 dots per inch = 600 pixels. At 600 DPI the same 2 inches would be 1200 pixels. A form that asks for 2 × 2 inches at 300 DPI therefore needs 600 × 600 pixels.',
    },
    {
      question: 'Does this page make a passport photo?',
      answer:
        'It makes a square photo of the right size from a photo you already have. Whether it is accepted also depends on the background, the head size and other rules in the official instructions, which this page does not check.',
    },
    {
      question: 'Can I print the photo at 2 × 2 inches?',
      answer: `Yes. With 300 in “${settings.dpi}”, a print shop or photo printer that follows the DPI prints it at 2 × 2 inches.`,
    },
    {
      question: 'Will a small photo be enlarged to 600 × 600?',
      answer:
        'Yes, a photo smaller than 600 pixels on a side is enlarged to fill the square. Enlarging cannot add detail, so start from a photo larger than 600 × 600 when you can.',
    },
    {
      question: 'Is the photo uploaded anywhere?',
      answer:
        'No. Your browser resizes it on your own device, and the photo is never sent to a server.',
    },
  ],
  sources: [],
});
