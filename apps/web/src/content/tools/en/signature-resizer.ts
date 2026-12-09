import type { ToolContent } from '../types';

export const signatureResizer: ToolContent = ({ settings }) => ({
  h1: 'Signature resizer',
  title: 'Signature Resizer: White Background, Exact Pixels and KB',
  description:
    'Turn a photo of your signature into a clean image on pure white at the pixels and KB a form asks for, like 140 × 60 px and 10–20 KB. Free and private.',
  answer:
    'Photograph your signature on white paper, choose the photo here, and download a clean JPG on a pure white background at the pixels and KB your form asks for.',
  howTo: [
    'Sign with a dark pen on plain white paper and take a sharp photo in good light, with no shadow across the page.',
    'Choose the photo, or drop it on the box above. The tool finds the ink, makes the paper pure white and trims the empty space around the signature.',
    `Type the pixels from the notification in “${settings.width}” and “${settings.height}”, and the size range in “${settings.minKb}” and “${settings.maxKb}”. The tool starts at 140 × 60 pixels and 10–20 KB.`,
    'Check the preview and the green line under it, then download the JPG and upload it to the form.',
  ],
  whyFail: [
    {
      problem: 'The tool says it could not find a signature.',
      fix: 'Sign with a darker pen on plain white paper and take the photo in daylight or under a bright lamp. A blank page or a very dark photo has no ink for the tool to find.',
    },
    {
      problem: 'Parts of the signature are missing or broken.',
      fix: `Light strokes were taken for paper. The result shows the ink level the tool chose: open “${settings.advanced}” and type a higher number in “${settings.inkLevel}”, such as 30 more, so lighter ink is kept.`,
    },
    {
      problem: 'Grey patches or shadows appear around the signature.',
      fix: `Type a lower number in “${settings.inkLevel}” than the one shown with the result, so shadows count as paper. A new photo in even light also helps.`,
    },
    {
      problem: 'The portal rejects the signature because of its width or height.',
      fix: 'Type the exact pixels from the notification. The signature is placed inside that size on white, so the file has exactly those pixels and the signature is never stretched.',
    },
    {
      problem: 'The portal says the signature file is too small in KB.',
      fix: `A signature on white takes very little space. Type the minimum in “${settings.minKb}”: the tool raises the quality first, and only if that is not enough does it add data that does not change the picture. With the pixels left empty, it may make the picture larger instead.`,
    },
  ],
  faqs: [
    {
      question: 'Do I need a scanner for my signature?',
      answer:
        'No. A sharp phone photo of the signature on white paper is enough. Hold the phone straight above the paper and keep your own shadow off the page.',
    },
    {
      question: 'What does the ink level do?',
      answer:
        'It decides how dark a pixel must be to count as ink. The tool chooses it for each photo and shows the number with the result; type your own number to keep lighter strokes or to drop shadows.',
    },
    {
      question: 'Will my signature be stretched to fit the size?',
      answer:
        'No. The signature keeps its shape and sits in the middle of the size you typed, with white space around it.',
    },
    {
      question: 'Can I sign with a blue pen?',
      answer:
        'Yes. The tool keeps the colour of your ink, darkens it if it is pale so it stays clear at small sizes, and turns the paper pure white. Check your notification in case it asks for a particular ink colour.',
    },
    {
      question: 'Is my signature sent anywhere?',
      answer:
        'No. Your browser cleans and resizes the photo on your own device, and the signature is never sent to a server.',
    },
    {
      question: 'Which size should my signature be?',
      answer:
        'Use the numbers in the official notification of your exam or job. The tool starts at 140 × 60 pixels and 10–20 KB only so that it works straight away.',
    },
  ],
  sources: [],
});
