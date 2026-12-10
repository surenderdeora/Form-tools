import type { ToolContent } from '../types';

export const compressPdf: ToolContent = ({ settings }) => ({
  h1: 'Compress PDF online',
  title: 'Compress PDF Online: Reduce PDF Size in KB',
  description:
    'Make a PDF smaller without losing quality, or bring it under the KB limit a form sets, such as 200 KB. Free, and your PDF never leaves your device.',
  answer: `Choose your PDF, pick “${settings.compressModes.lossless}”, or “${settings.compressModes.target}” and type the limit in KB, then download the smaller PDF.`,
  howTo: [
    'Choose your PDF, or drop it on the box above.',
    `Under “${settings.compressMode}”, pick “${settings.compressModes.lossless}” to keep the text and pictures exactly as they are, or “${settings.compressModes.target}” to bring the file under a limit.`,
    `For a limit, type it in “${settings.maxKb}”, such as 200 for 200 KB. If the form also sets a smallest size, type it in “${settings.minKb}”.`,
    'Check the size and the line below it that says whether the PDF meets the limit, then download the new PDF.',
  ],
  whyFail: [
    {
      problem: 'The portal says the PDF is too large.',
      fix: `Choose “${settings.compressModes.target}” and type the portal’s limit in KB. The PDF is made at most that many bytes counted the strict way, so it passes whether the portal counts 1 KB as 1000 or 1024 bytes.`,
    },
    {
      problem: 'The PDF hardly got smaller.',
      fix: `“${settings.compressModes.lossless}” removes only what the PDF does not need, such as hidden details and leftovers of old edits. Scanned pages are pictures already, so they shrink little. Choose “${settings.compressModes.target}” to make them smaller.`,
    },
    {
      problem: 'The text in the new PDF can no longer be selected.',
      fix: 'To reach a small limit, the pages were saved as pictures, and the result says so. Most portals only need the pages to be readable. If yours needs text that can be selected, try a larger limit, or split the PDF and upload the parts.',
    },
    {
      problem: 'The tool says the PDF cannot get under the limit.',
      fix: 'The message gives the smallest size it reached. Raise the limit if the form allows it, or cut the PDF into parts with the split PDF tool and compress each part.',
    },
    {
      problem: 'The PDF is password-protected.',
      fix: 'Open it with its password, save or print it as a new PDF without one, and compress the new file. A locked PDF cannot be read here.',
    },
    {
      problem: 'The portal says a digital signature is invalid.',
      fix: 'A digital signature covers the exact bytes of the signed file, so any new file breaks it. If the portal checks signatures, upload the original signed PDF.',
    },
  ],
  faqs: [
    {
      question: 'Will my PDF lose quality?',
      answer: `With “${settings.compressModes.lossless}”, no: text, pictures and links stay exactly as they are. With “${settings.compressModes.target}”, the PDF is first made smaller the same way, and only if it is still too large are its pages saved as pictures, at the sharpest quality that fits.`,
    },
    {
      question: 'How small can a PDF get?',
      answer:
        'It depends on the number of pages and what is on them. A page of plain text can be very small, while a scanned page with a photo needs more. If the limit cannot be reached, the tool tells you the smallest size it reached.',
    },
    {
      question: 'Why is the file a little under my limit?',
      answer:
        'Portals count 1 KB as 1000 or as 1024 bytes. The PDF is made to fit the stricter reading, so it passes either way. The exact bytes show below the result.',
    },
    {
      question: 'Does the number of pages change?',
      answer:
        'No. Every page stays, in the same order and at the same paper size. The result counts the pages and shows the number.',
    },
    {
      question: 'What does the minimum size do?',
      answer: `Some forms turn down files that are too small. If you type a “${settings.minKb}”, a smaller result gets unused filler data added, which does not change the pages.`,
    },
    {
      question: 'Is my PDF uploaded anywhere?',
      answer:
        'No. Your browser compresses it on your own phone or computer, and the PDF never leaves your device. The new file also leaves out hidden details, such as the author and the program that made it.',
    },
  ],
  sources: [],
});
