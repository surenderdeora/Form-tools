import type { ToolContent } from '../types';

export const photoResizer: ToolContent = ({ settings }) => ({
  h1: 'Photo resizer for exam forms',
  title: 'Photo Resizer for Exam Forms: Exact Pixels and KB',
  description:
    'Resize an exam photo to the exact pixels and KB the application asks for, like 200 × 230 px and 20–50 KB. Free, private and made for phones.',
  answer:
    'Choose your photo, type the pixels and the KB range from the exam notification, and download a JPG with exactly that width and height inside the size range.',
  howTo: [
    'Choose your photo, or drop it on the box above. A recent, sharp photo of your face works best.',
    `Type the width and height from the notification in “${settings.width}” and “${settings.height}”. The tool starts at 200 × 230 pixels.`,
    `Type the size range from the notification in “${settings.minKb}” and “${settings.maxKb}”. The tool starts at 20 to 50 KB.`,
    `If your photo has another shape, the tool crops its edges to fill the size. To keep the whole photo inside a white border, open “${settings.advanced}” and choose “${settings.fits.contain}”.`,
    'Check the green line under the result, then download the JPG and upload it to the form.',
  ],
  whyFail: [
    {
      problem: 'The portal rejects the photo because of its width or height.',
      fix: `Type the exact pixels the notification gives. “${settings.lockDimensions}” is on in this tool, so the file keeps those pixels and only the quality changes to fit the KB range.`,
    },
    {
      problem: 'The notification gives the photo size in cm or mm, not in pixels.',
      fix: `Choose the unit in “${settings.unit}” and type the DPI the notification states in the field that appears. The tool works out the pixels and writes the DPI into the file.`,
    },
    {
      problem: 'Your face is cut off or looks too small after resizing.',
      fix: 'When the shapes differ, the tool crops from the centre. Crop the photo around your head and shoulders first with the crop tool, then resize the cropped photo here.',
    },
    {
      problem: 'The portal says the photo is below the minimum size in KB.',
      fix: `Type that minimum in “${settings.minKb}”. The tool raises the quality, and only when that is not enough adds filler data that does not change the picture.`,
    },
    {
      problem: 'The photo looks blurry or blocky in the preview.',
      fix: 'Start from a sharp photo with more pixels than the form asks for. Enlarging a small photo cannot add detail that it never had.',
    },
  ],
  faqs: [
    {
      question: 'Which pixels and KB should I use for my exam?',
      answer:
        'Use the numbers in the official notification of your exam. They differ between exams and can change from one year to the next, so check the notification before every application.',
    },
    {
      question: 'Why does the tool start at 200 × 230 pixels and 20–50 KB?',
      answer:
        'These are only starting values, so the tool works the moment you add a photo. Replace them with the numbers your notification gives.',
    },
    {
      question: 'Does resizing change how I look in the photo?',
      answer:
        'No. It changes the number of pixels and the JPG quality, and crops the edges when the shape is different. Your face, the colours and the background stay as they are.',
    },
    {
      question: 'Is the photo sent to a server?',
      answer:
        'No. The resizing runs in your browser on your own phone or computer, and the photo never leaves it.',
    },
    {
      question: 'Can a small photo be made bigger?',
      answer: `Yes. “${settings.allowUpscale}” is on here, so a small photo is enlarged to the pixels you typed. It may look softer, so use a larger original if you have one.`,
    },
    {
      question: `What does “${settings.lockDimensions}” do?`,
      answer:
        'It keeps the width and height you typed, and the tool reaches the KB range by changing only the quality. Turn it off when a form sets only a largest size, so the picture may become smaller instead.',
    },
    {
      question: 'Can I add my name and the date below the photo?',
      answer:
        'If your form asks for them, add them first with Add Name and Date on Photo, then resize the result here to the pixels and KB the form needs.',
    },
  ],
  sources: [],
});
