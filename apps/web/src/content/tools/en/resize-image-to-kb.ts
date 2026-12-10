import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const resizeImageToKb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to KB',
  title: 'Resize Image to KB Online, Free and Private',
  description:
    'Make a photo or scan the exact size in KB that a form asks for, like 20 KB or 50 KB. Free, works on phones, and the file never leaves your device.',
  answer:
    'Choose a photo, type the largest size your form allows, like 20 KB or 50 KB, and download a JPG that fits it, checked to the exact byte.',
  howTo: [
    'Choose a photo or a scan, or drop it on the box above. You can add several at once.',
    `Type the largest size the form allows in “${settings.maxKb}”. If the form also gives a smallest size, type it in “${settings.minKb}”.`,
    'Leave width and height empty to keep the picture as it is, or type the pixels the form asks for.',
    'Check the green line under the result, which confirms the size, then download the file and upload it to the form.',
  ],
  whyFail: [
    {
      problem: 'The portal says the file is too large, but your computer shows it under the limit.',
      fix: 'Portals count 1 KB as 1000 or as 1024 bytes. This tool keeps the file within the limit either way, so a 50 KB limit gives a file of at most 50,000 bytes.',
    },
    {
      problem: 'The portal says the file is too small.',
      fix: `Type the smallest size the form allows in “${settings.minKb}”. The tool raises the quality first and, only if that is not enough, adds filler data that does not change the picture.`,
    },
    {
      problem: 'The form accepts only JPG or JPEG files.',
      fix: `Keep “${settings.format}” on JPG. JPG and JPEG are the same format, so a .jpg file passes a JPEG rule.`,
    },
    {
      problem: 'The form asks for exact pixels, such as 200 × 230.',
      fix: `Type the width and height, then open “${settings.advanced}” and turn on “${settings.lockDimensions}”, so the tool lowers only the quality and never the pixels.`,
    },
    {
      problem: 'The photo looks blurry after resizing.',
      fix: 'A very small limit leaves little room for detail. Crop the photo close to the face first, or use the largest size the form allows.',
    },
  ],
  faqs: [
    {
      question: 'Is my photo uploaded anywhere?',
      answer:
        'No. Your own browser resizes the photo on your phone or computer. It is never sent to a server, so nobody else can see it.',
    },
    {
      question: 'Why does the result show both KB and bytes?',
      answer:
        'Forms count 1 KB as 1000 or 1024 bytes and rarely say which. The exact bytes let you check the file against the limit yourself, and the tool always keeps within the stricter reading.',
    },
    {
      question: 'What if my photo cannot get small enough?',
      answer:
        'The tool lowers the quality only as far as the picture stays clear, then the number of pixels. If you fixed the pixels, it can only lower the quality; when even the lowest quality is not enough, it tells you the smallest size it could make, so you can allow more KB or fewer pixels.',
    },
    {
      question: 'Can I resize many photos at once?',
      answer: `Yes. Add up to ${String(TOOL_QUEUE_MAX_FILES)} photos. Each one is resized with the same settings, and you can download them one by one or together in a ZIP file.`,
    },
    {
      question: 'Will the shape of my photo change?',
      answer: `No. With width and height empty, the shape stays the same. If you type both and they make another shape, “${settings.advanced}” lets you crop to fill, fit the photo inside a white border, or stretch it.`,
    },
    {
      question: 'Does it work on a phone?',
      answer:
        'Yes. It works in current browsers on Android phones and iPhones. The resizing happens on the phone itself, so it uses no mobile data once the tool has loaded.',
    },
    {
      question: 'What is the difference between KB and pixels?',
      answer:
        'KB is how much space the file takes. Pixels are how many dots wide and tall the picture is. A form can set a limit for each, so check the official notification for both.',
    },
  ],
  sources: [],
});
