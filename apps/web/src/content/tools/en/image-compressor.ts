import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const imageCompressor: ToolContent = ({ settings }) => ({
  h1: 'Image compressor',
  title: 'Image Compressor: Make Many Photos Smaller at Once',
  description: `Make photos and scans smaller for email, chat and uploads. Compress up to ${String(TOOL_QUEUE_MAX_FILES)} images in one go and save them as a ZIP. Nothing leaves your device.`,
  answer:
    'Add your photos, set the largest size each file may have, and download the smaller copies one by one or all together in a ZIP file.',
  howTo: [
    `Choose photos or scans, or drop them on the box above. You can add up to ${String(TOOL_QUEUE_MAX_FILES)} at a time.`,
    `Set the largest size for each file in “${settings.maxKb}”. The tool starts at 200 KB.`,
    `Keep “${settings.format}” on JPG for photos. Choose PNG only for screenshots or drawings with large areas of one colour.`,
    'Download the files one by one, or all together with the button for a ZIP file.',
  ],
  whyFail: [
    {
      problem: 'Some photos come out with fewer pixels than before.',
      fix: 'The tool lowers the quality only as far as the picture stays clear, and then makes it smaller to reach the limit. Allow more KB to keep more pixels.',
    },
    {
      problem: 'A PNG file does not get small enough.',
      fix: 'PNG suits flat colours, not photos: a photo saved as PNG stays large even with fewer colours. Choose JPG for photos and the same limit is easy to reach.',
    },
    {
      problem: 'The website still says the file is too large.',
      fix: 'Make sure you uploaded the new file and not the original: the new names start with image-compressor. If the limit counts all files together, set a smaller size for each one.',
    },
    {
      problem: 'The ZIP file does not open on a phone.',
      fix: 'Most phones open ZIP files in their Files app. Forms take one file at a time anyway, so for an upload download the files one by one.',
    },
  ],
  faqs: [
    {
      question: 'How many images can I compress at once?',
      answer: `Up to ${String(TOOL_QUEUE_MAX_FILES)}. They are compressed one after another on your device, so a large batch takes a little longer on an older phone.`,
    },
    {
      question: 'Does compressing reduce the quality?',
      answer:
        'JPG compression removes fine detail that is hard to see at normal sizes. The tool picks the highest quality that fits your limit, so a generous limit keeps photos close to the original.',
    },
    {
      question: 'Are my photos uploaded to compress them?',
      answer:
        'No. Your browser compresses them on your own device, so they are never sent anywhere and the tool keeps working on a slow connection once the page has loaded.',
    },
    {
      question: 'Does it remove the location and camera details from photos?',
      answer:
        'Yes. Photos from phones often store the place, the time and the camera model. The tool leaves all of that out of the new files.',
    },
    {
      question: 'Can I compress HEIC photos from an iPhone?',
      answer:
        'If your browser can open HEIC photos, they work here. If it cannot, the tool tells you how to share the photo from the iPhone as a JPG instead.',
    },
    {
      question: 'What is the difference from Resize Image to KB?',
      answer:
        'Both use the same settings. This page starts at 200 KB for sharing and general uploads; Resize Image to KB starts at 50 KB for the smaller limits of application forms.',
    },
  ],
  sources: [],
});
