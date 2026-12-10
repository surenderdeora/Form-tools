import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const jpgToPdf: ToolContent = ({ settings }) => ({
  h1: 'JPG to PDF converter',
  title: 'JPG to PDF: Convert Photos to One PDF Online',
  description:
    'Put one or many photos into a single PDF, one photo per page, on A4, Letter or pages the size of each photo. Free, and your photos stay on your device.',
  answer:
    'Choose your photos, put them in order, pick the page size, and download one PDF with a photo on each page.',
  howTo: [
    'Choose your photos, or drop them on the box above. You can add more later.',
    'Put them in the order you want with the arrows beside each photo. The first photo becomes page 1.',
    `Under “${settings.pageSize}”, pick “${settings.pageSizes.a4}”, “${settings.pageSizes.letter}” or “${settings.pageSizes.fit}”, and set “${settings.margin}”, the white space around each photo.`,
    `If the form sets a size limit, type it in “${settings.maxKb}”. Then check the result and download the PDF.`,
  ],
  whyFail: [
    {
      problem: 'The portal says the PDF is too large.',
      fix: `Type the portal’s limit in “${settings.maxKb}”. If the photos together are too large for it, they are saved again at the sharpest quality that fits.`,
    },
    {
      problem: 'The pages are in the wrong order.',
      fix: 'Use the arrows beside each photo before downloading. The PDF is made again each time the order changes, and the numbers show where each photo goes.',
    },
    {
      problem: 'A photo is sideways in the PDF.',
      fix: 'Phone photos carry a note that says which way is up, and each photo is turned by it. If a photo was taken sideways to begin with, turn it with the crop image tool first, then add it here.',
    },
    {
      problem: 'The portal wants each document as a separate PDF.',
      fix: 'Make one PDF at a time: add only the photos of one document, download the PDF, then remove them and add the photos of the next.',
    },
    {
      problem: 'The photo looks small on the page.',
      fix: `Lower “${settings.margin}”, or choose “${settings.pageSizes.fit}” so that each page is exactly the size of its photo.`,
    },
  ],
  faqs: [
    {
      question: 'Do my photos lose quality?',
      answer:
        'JPG photos go into the PDF exactly as they are, so nothing is lost. Other formats, such as PNG, are saved as JPG at a high quality first. Only when a size limit is too small for the photos are they saved smaller.',
    },
    {
      question: 'How many photos can I put in one PDF?',
      answer: `Up to ${String(TOOL_QUEUE_MAX_FILES)} photos, each on its own page, as long as they fit the size shown in the box above together.`,
    },
    {
      question: 'Which page size should I choose?',
      answer: `“${settings.pageSizes.a4}” is the usual paper size in India and most countries, and “${settings.pageSizes.letter}” is used in the USA and Canada. “${settings.pageSizes.fit}” makes each page exactly as large as its photo, with no white border unless you set a margin.`,
    },
    {
      question: 'Are photos turned to fit the page?',
      answer:
        'Yes. On A4 and Letter, the page of a photo that is wider than it is tall is turned to landscape, so each photo is as large as the page allows.',
    },
    {
      question: 'What happens to transparent PNG images?',
      answer: 'Their transparent parts become white, the colour of the page.',
    },
    {
      question: 'Are my photos uploaded anywhere?',
      answer:
        'No. Your browser makes the PDF on your own phone or computer, and your photos never leave your device. Hidden details in the photos, such as where they were taken, are left out of the PDF.',
    },
  ],
  sources: [],
});
