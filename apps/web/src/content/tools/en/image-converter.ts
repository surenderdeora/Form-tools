import { CANVAS_LIMITS, TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const imageConverter: ToolContent = ({ settings }) => ({
  h1: 'Image converter: JPG, PNG and WebP',
  title: 'Image Converter: PNG to JPG, JPG to PNG, WebP to JPG',
  description:
    'Convert images between JPG, PNG and WebP in your browser, one file or many at once. Free and private: your images never leave your device.',
  answer:
    'Choose your images, pick JPG, PNG or WebP, and download each converted file, or all of them together in a ZIP file.',
  howTo: [
    `Choose the images, or drop them on the box above. You can add up to ${String(TOOL_QUEUE_MAX_FILES)} at once.`,
    `Pick the format in “${settings.format}”. If a form names a format, choose that one.`,
    `For JPG and WebP, set “${settings.quality}”. A higher number keeps more detail and makes a larger file.`,
    'Download each file, or all of them together in a ZIP file.',
  ],
  whyFail: [
    {
      problem: 'The form says only JPG or JPEG files are allowed.',
      fix: 'Convert to JPG here. JPG and JPEG are two names for the same format, so the new file passes either rule.',
    },
    {
      problem: 'A transparent logo or signature turns white after converting to JPG.',
      fix: 'JPG cannot store transparency, so transparent areas become white. Choose PNG or WebP to keep them transparent.',
    },
    {
      problem: 'The converted PNG is much larger than the JPG was.',
      fix: 'PNG stores every pixel without loss, which takes far more space for photos. Use JPG for photos, or make the file smaller afterwards with the image compressor.',
    },
    {
      problem: 'An iPhone photo in HEIC format will not convert.',
      fix: 'Your browser cannot open HEIC photos. On the iPhone, go to Settings › Camera › Formats and choose Most Compatible, or share the photo as JPG, then convert it again here.',
    },
  ],
  faqs: [
    {
      question: 'Which formats can I convert?',
      answer:
        'JPG, PNG, WebP, GIF and BMP files become JPG, PNG or WebP. HEIC and AVIF photos work too in browsers that can open them.',
    },
    {
      question: 'Does converting change the width and height of my image?',
      answer: `No, except for pictures larger than ${String(CANVAS_LIMITS.workingMaxSide)} pixels on their longest side: those are made smaller so that phones can process them, and the result says so. JPG and WebP files are saved at the quality you choose, and PNG files without loss.`,
    },
    {
      question: 'Are my images uploaded to be converted?',
      answer:
        'No. Your browser converts them on your own phone or computer, and they never leave it.',
    },
    {
      question: 'What happens to an animated GIF?',
      answer:
        'Only its first frame is kept, because the JPG, PNG and WebP files this tool makes are still images.',
    },
    {
      question: 'Why does my browser save WebP as JPG?',
      answer:
        'Some browsers can show WebP images but cannot save them. The tool then saves a JPG instead and says so next to the result.',
    },
    {
      question: 'Is the location and camera information kept?',
      answer:
        'No. The converted files leave out hidden details such as the location, the time and the camera model, so they are safer to share.',
    },
  ],
  sources: [],
});
