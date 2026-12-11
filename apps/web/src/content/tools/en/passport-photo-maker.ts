import type { ToolContent } from '../types';

export const passportPhotoMaker: ToolContent = ({ settings, presets }) => ({
  h1: 'Passport and visa photo maker',
  title: 'Passport and Visa Photo Maker: Verified Official Sizes',
  description:
    'Make a passport or visa photo at the exact pixels and file size of verified official rules. Crop your photo and download it. Free, and private.',
  answer:
    'Choose the passport or visa, choose a photo of yourself, place the box over your head and shoulders, and download the photo at the exact size the official rules ask for.',
  howTo: [
    `Under “${presets.passportLabel}”, type the country or the visa and choose it from the list. Only rules checked against an official source are listed; the link under the box shows them with the source.`,
    'Choose a photo of yourself, taken straight on against a plain background, or drop it on the box above.',
    `If the photo is sideways, press “${settings.turnLeft}” or “${settings.turnRight}” until it is the right way up. Drag the box over your head and shoulders: it keeps the shape the rules ask for, and its corners make it larger or smaller.`,
    'Check the result below the photo. It shows the pixels, the file size and whether the photo meets the rules. Then download it.',
  ],
  whyFail: [
    {
      problem: 'The photo is rejected because of its background.',
      fix: 'This tool does not change the background. Take the photo again in front of a plain wall of the colour the rules ask for, with even light and no shadow behind you.',
    },
    {
      problem: 'The face is too small or too large.',
      fix: 'Drag the corners of the box closer around your head and shoulders, or further out. The page linked under the box has the official source, which says how the face should fill the photo.',
    },
    {
      problem: 'The photo looks blurry.',
      fix: 'A small box holds few pixels, which the tool enlarges to the size the rules ask for. Make the box larger, or use a sharper photo taken closer.',
    },
    {
      problem: 'The photo shows sideways after uploading.',
      fix: `Turn it here with “${settings.turnLeft}” or “${settings.turnRight}” and download it again. The new file is saved the right way up, so every portal shows it as you see it.`,
    },
    {
      problem: 'The passport or visa I need is not in the list.',
      fix: 'Only rules checked against an official source are listed, and others are added once they are checked. Until then, use the crop image and photo resizer tools with the sizes from the official rules.',
    },
  ],
  faqs: [
    {
      question: 'Which passports and visas can I make photos for?',
      answer: `The ones listed under “${presets.passportLabel}”. Each is added only after its rules were checked against the official source, which the page linked under the box shows with the date of the check.`,
    },
    {
      question: 'Does the tool change the background or my clothes?',
      answer:
        'No. It crops and resizes the photo you choose and nothing else, so take the photo in front of a plain background, as the rules ask.',
    },
    {
      question: 'Why does the box keep the same shape?',
      answer:
        'It has the shape of the photo the rules ask for, so the part you keep fills the photo exactly, without white borders and without being stretched.',
    },
    {
      question: 'Can I print the photo?',
      answer:
        'When the rules give the size in millimetres, the file states the DPI that turns its pixels into those millimetres, so it prints at that size when printed at 100 %.',
    },
    {
      question: 'Can I make several photos at once?',
      answer:
        'One at a time, because each photo needs its own box. After downloading one, choose the next photo: the passport or visa stays chosen.',
    },
    {
      question: 'Is my photo uploaded anywhere?',
      answer:
        'No. Your browser makes the photo on your own phone or computer, and it never leaves your device. The new file has no hidden location, time or camera details.',
    },
  ],
  sources: [],
});
