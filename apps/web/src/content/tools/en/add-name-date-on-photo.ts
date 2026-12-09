import type { ToolContent } from '../types';

export const addNameDateOnPhoto: ToolContent = ({ settings }) => ({
  h1: 'Add name and date on photo',
  title: 'Add Name and Date on Photo for Exam Forms',
  description:
    'Print your name and a date in a white strip under your photo, in English or Hindi, at the pixels and KB your form asks for. Free and private.',
  answer:
    'Choose your photo, type your name and pick the date, then download a JPG with both printed in a white strip under the photo, at the pixels and KB your form asks for.',
  howTo: [
    'Choose your photo, or drop it on the box above.',
    `Type your name in “${settings.name}” and pick the date in “${settings.date}”, or press “${settings.today}”. In “${settings.dateFormat}”, choose the order your form uses.`,
    `Type the pixels from the notification in “${settings.width}” and “${settings.height}”; the strip is part of that size. Type the size limit in “${settings.maxKb}”. The tool starts at 50 KB.`,
    'Check in the preview that the name and the date are easy to read, then download the photo and upload it to the form.',
  ],
  whyFail: [
    {
      problem: "The tool says the name doesn't fit.",
      fix: `Write middle names as initials, or open “${settings.advanced}” and type a larger number in “${settings.stripHeight}”. A larger size in pixels also leaves more room for the text.`,
    },
    {
      problem: 'The text is hard to read.',
      fix: `The text is set as large as the strip allows. Make the strip taller in “${settings.stripHeight}”, shorten the name, or use more pixels if the form allows it.`,
    },
    {
      problem: 'The portal rejects the photo because of its width or height.',
      fix: `Type the exact pixels in “${settings.width}” and “${settings.height}”. The strip is counted inside that height, so the whole image has exactly the size you typed.`,
    },
    {
      problem: 'The face is cut off at the top or the sides.',
      fix: 'When the size you type has a different shape from your photo, the photo is cropped from the centre to fill it. Crop the photo first so your face is in the middle, then add the name and date here.',
    },
    {
      problem: 'The portal says the file is too large or too small.',
      fix: `Type the limits in “${settings.maxKb}” and “${settings.minKb}”. The green line under the result shows that the file meets them, and the exact size in bytes is shown with it.`,
    },
    {
      problem: 'The day and the month are swapped.',
      fix: `Choose the order your form uses in “${settings.dateFormat}”. DD/MM/YYYY puts the day first, so 07/03/2026 is 7 March 2026.`,
    },
  ],
  faqs: [
    {
      question: 'Can I write my name in Hindi?',
      answer:
        'Yes. Type it in Hindi or in English. The tool uses a font with both scripts, so a name in Devanagari prints as you typed it.',
    },
    {
      question: 'Which date should I print?',
      answer:
        'The date your official notification asks for, such as the day the photo was taken. The tool prints any date you pick, in the order you choose.',
    },
    {
      question: 'Can I print only my name, or only the date?',
      answer: `Yes. Leave the date empty to print only the name, or leave the name empty to print only the date. If you have already picked a date, press “${settings.clearDate}”.`,
    },
    {
      question: 'Does the strip make my photo smaller?',
      answer:
        'If you type a size in pixels, the strip is part of it, so the photo above it gets shorter by the height of the strip. If you leave the size empty, the strip is added under the photo and the image gets taller.',
    },
    {
      question: 'Will the photo lose quality?',
      answer:
        'It is saved at the highest quality that fits your size limit. A very small limit in KB, or enlarging a small photo to the pixels you typed, can make it look softer.',
    },
    {
      question: 'Can I add names to photos of several people?',
      answer:
        'Yes, one photo at a time. After downloading one, choose the next photo: the date and the settings stay as they are, so only the name needs changing.',
    },
    {
      question: 'Is my name uploaded or saved anywhere?',
      answer:
        'No. Your photo, name and date stay in your browser on your own device. They are not uploaded or saved, and they are not added to the page address, so a copied settings link does not contain them.',
    },
  ],
  sources: [],
});
