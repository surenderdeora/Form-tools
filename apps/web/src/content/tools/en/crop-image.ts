import { CANVAS_LIMITS } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const cropImage: ToolContent = ({ settings }) => ({
  h1: 'Crop image online',
  title: 'Crop Image Online: Crop, Rotate and Flip Photos',
  description:
    'Crop a photo to any shape, such as square, 3:4 or 3.5 × 4.5 cm, and turn or flip it the right way up. Free, and your photo never leaves your device.',
  answer:
    'Choose your photo, turn it the right way up if needed, drag the box over the part to keep, and download it as JPG, PNG or WebP at the exact pixels of the box.',
  howTo: [
    'Choose your photo, or drop it on the box above.',
    `If the photo is sideways or upside down, press “${settings.turnLeft}” or “${settings.turnRight}” until it is the right way up. “${settings.mirror}” swaps left and right, as in a selfie.`,
    `Under “${settings.shape}”, pick the shape the form asks for, such as “${settings.shapes['3x4']}” or “${settings.shapes['35x45']}”, or “${settings.shapes.free}” for a box of any shape. Drag the box over the part to keep, and drag its corners to make it larger or smaller.`,
    `To crop to exact pixels, open “${settings.exactCrop}” and type the size of the box and where it starts. Check the result below the photo, then download it.`,
  ],
  whyFail: [
    {
      problem: 'The portal says the photo has the wrong width or height.',
      fix: `A cropped photo has the pixels of its box. Type the exact pixels in “${settings.exactCrop}”, or crop to the right shape here and then set the size with the photo resizer.`,
    },
    {
      problem: 'The photo shows sideways after uploading.',
      fix: 'Some phones save photos turned, with a note in the file that says which way is up, and some portals ignore the note. Turn the photo here and download it: the new file is saved the right way up, without the note.',
    },
    {
      problem: 'The portal says the file is too large.',
      fix: `Cropping makes the picture smaller, but the file may still be over the limit. Lower “${settings.quality}”, or crop here and then bring the file under the limit with the resize image to KB tool.`,
    },
    {
      problem: 'The face is too small or too large.',
      fix: 'If the form says how much of the photo the face should fill, drag the box closer around the head and shoulders, or further out, and keep the shape the form asks for.',
    },
    {
      problem: 'Things at the edges should not be in the photo.',
      fix: `Drag the sides of the box in until they are gone. With “${settings.shapes.free}” as the shape, each side moves on its own.`,
    },
    {
      problem: 'The portal accepts only JPG files.',
      fix: `Choose JPG under “${settings.format}”. JPG and JPEG are two names for the same format, so the file meets both. A transparent background becomes white in JPG.`,
    },
  ],
  faqs: [
    {
      question: 'Does cropping lower the quality of my photo?',
      answer:
        'The part you keep has the same pixels as in your photo. It is saved once, at the quality you choose for JPG and WebP, and PNG is saved without any loss.',
    },
    {
      question: 'Which shape should I choose for a form?',
      answer: `The one in the form's official notification. If it gives a size in pixels, open “${settings.exactCrop}” and type it; if it gives centimetres, such as 3.5 × 4.5 cm, choose that shape here and set the pixels with the photo resizer.`,
    },
    {
      question: 'Can I crop to exact pixels?',
      answer: `Yes. Open “${settings.exactCrop}” and type the width and the height of the box, and how far it starts from the left and from the top. Photos larger than ${String(CANVAS_LIMITS.workingMaxSide)} pixels on their longest side are made smaller first, so that phones can process them, and the result says so.`,
    },
    {
      question: 'How do I fix a mirrored selfie?',
      answer: `Press “${settings.mirror}”. It swaps left and right, so writing in the photo reads the right way again.`,
    },
    {
      question: `What does “${settings.startOver}” do?`,
      answer: `“${settings.startOver}” turns the photo back the way it came and puts the box back where it started, as the largest box of the chosen shape.`,
    },
    {
      question: 'Can I crop several photos at once?',
      answer:
        'One at a time, because each photo needs its own box. After downloading one, choose the next photo: the shape and the format stay as they are.',
    },
    {
      question: 'Is my photo uploaded anywhere?',
      answer:
        'No. Your browser crops it on your own phone or computer, and it never leaves your device. The new file has no hidden location, time or camera details.',
    },
  ],
  sources: [],
});
