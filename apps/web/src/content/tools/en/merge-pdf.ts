import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const mergePdf: ToolContent = () => ({
  h1: 'Merge PDF files',
  title: 'Merge PDF Files Online: Combine PDFs into One',
  description:
    'Join two or more PDFs into one file, in the order you choose, without losing quality. Free, and your files never leave your device.',
  answer:
    'Choose two or more PDFs, put them in order with the arrows, and download one PDF with all of their pages.',
  howTo: [
    'Choose your PDFs, or drop them on the box above. You can add more later.',
    'Put them in order with the arrows beside each file. The pages of the first file come first.',
    'Check the number of pages and the size of the result, then download the merged PDF.',
  ],
  whyFail: [
    {
      problem: 'The merged PDF is too large for the portal.',
      fix: 'Bring it under the limit with the compress PDF tool, typing the portal’s limit in KB.',
    },
    {
      problem: 'A file cannot be merged.',
      fix: 'The message names the file by its place in the list. It may be damaged or password-protected: open it, save it as a new PDF, and add that file instead.',
    },
    {
      problem: 'The files are in the wrong order.',
      fix: 'Move them with the arrows before downloading. The PDF is made again each time the order changes.',
    },
    {
      problem: 'The portal says a digital signature is invalid.',
      fix: 'A digital signature covers the exact bytes of the signed file, so a merged file breaks it. If the portal checks signatures, upload the signed PDF on its own.',
    },
  ],
  faqs: [
    {
      question: 'Do the pages lose quality?',
      answer:
        'No. The pages are copied as they are, with their text, pictures and links, so nothing is saved again at a lower quality.',
    },
    {
      question: 'How many PDFs can I merge?',
      answer: `Up to ${String(TOOL_QUEUE_MAX_FILES)} files at a time, as long as they fit the size shown in the box above together.`,
    },
    {
      question: 'Can I merge only some pages of a file?',
      answer:
        'Keep those pages in a new PDF with the split PDF tool first, then merge the new file.',
    },
    {
      question: 'Does the merged PDF keep the authors and titles of the files?',
      answer:
        'No. Hidden details such as authors, titles and the programs that made the files are left out of the merged PDF.',
    },
    {
      question: 'Are my PDFs uploaded anywhere?',
      answer:
        'No. Your browser merges the files on your own phone or computer, and they never leave your device.',
    },
  ],
  sources: [],
});
