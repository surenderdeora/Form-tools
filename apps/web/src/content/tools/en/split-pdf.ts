import type { ToolContent } from '../types';

export const splitPdf: ToolContent = ({ settings }) => ({
  h1: 'Split PDF pages',
  title: 'Split PDF Online: Extract or Separate PDF Pages',
  description:
    'Cut a PDF into ranges or single pages, or keep only the pages you need in one new PDF. Free, and your PDF never leaves your device.',
  answer:
    'Choose your PDF, pick how to split it, type the pages, and download each new PDF, or all of them at once as a ZIP.',
  howTo: [
    'Choose your PDF, or drop it on the box above.',
    `Under “${settings.splitMode}”, pick “${settings.splitModes.ranges}”, “${settings.splitModes['each-page']}” or “${settings.splitModes.extract}”.`,
    'Type the pages, such as 1-3, 4-6 for two new PDFs, or 1, 3-5 for the pages to keep. Page 1 is the first page, as your PDF reader numbers it.',
    'Download each new PDF on its own, or all of them at once as a ZIP file.',
  ],
  whyFail: [
    {
      problem: 'The portal wants each document as its own PDF.',
      fix: `Choose “${settings.splitModes.ranges}” and type the pages of each document as a range, such as 1-2, 3-5. Each range becomes its own PDF.`,
    },
    {
      problem: 'The tool says the page numbers do not match the PDF.',
      fix: 'The PDF ends before some of the numbers you typed. Use page numbers from 1 up to its last page, which your PDF reader shows.',
    },
    {
      problem: 'A new PDF is still too large for the portal.',
      fix: 'Bring it under the limit with the compress PDF tool, typing the portal’s limit in KB.',
    },
    {
      problem: 'A page that is not needed is in the PDF.',
      fix: `Choose “${settings.splitModes.extract}” and type every page except that one, such as 1-2, 4-8.`,
    },
  ],
  faqs: [
    {
      question: 'How do I type page ranges?',
      answer:
        'Separate pages and ranges with commas, and join the first and the last page of a range with a hyphen, such as 1-3, 5, 8-10.',
    },
    {
      question: `What is the difference between “${settings.splitModes.ranges}” and “${settings.splitModes.extract}”?`,
      answer: `“${settings.splitModes.ranges}” makes a PDF of each range typed. “${settings.splitModes.extract}” puts all the pages typed into one PDF, in the order typed, each page once.`,
    },
    {
      question: 'Can I change the order of the pages?',
      answer: `Yes. With “${settings.splitModes.extract}”, the pages go into the new PDF in the order you type them, such as 3, 1, 2.`,
    },
    {
      question: 'Do the pages lose quality?',
      answer: 'No. The pages are copied as they are, with their text, pictures and links.',
    },
    {
      question: 'How are the new files named?',
      answer:
        'A PDF of one page is named after that page, and a longer one after its place in the list, followed by its size in KB.',
    },
    {
      question: 'Is my PDF uploaded anywhere?',
      answer:
        'No. Your browser splits it on your own phone or computer, and the PDF never leaves your device.',
    },
  ],
  sources: [],
});
