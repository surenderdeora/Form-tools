import type { ToolContent } from '../types';

export const pdfToJpg: ToolContent = ({ settings }) => ({
  h1: 'PDF to JPG converter',
  title: 'PDF to JPG: Convert PDF Pages to Images Online',
  description:
    'Turn every page of a PDF, or only the pages you choose, into JPG pictures at the DPI and quality you set. Free, and your PDF never leaves your device.',
  answer:
    'Choose your PDF, type the pages you want or leave the field empty for all of them, and download each page as a JPG, or every page at once as a ZIP.',
  howTo: [
    'Choose your PDF, or drop it on the box above.',
    `To convert only some pages, type them in “${settings.pages}”, such as 1-3, 5. Leave it empty to convert every page.`,
    `Set “${settings.renderDpi}”: 150 suits screens and most forms, and 300 suits printing.`,
    'Download each page on its own, or all of them at once as a ZIP file.',
  ],
  whyFail: [
    {
      problem: 'The portal says the image is too large.',
      fix: `Lower “${settings.renderDpi}” or “${settings.quality}”, or bring the picture of the page under the limit with the resize image to KB tool.`,
    },
    {
      problem: 'The text in the picture is blurry.',
      fix: `Raise “${settings.renderDpi}”, such as to 200 or 300. Each step up makes the picture sharper and the file larger.`,
    },
    {
      problem: 'The portal asks for one page as a JPG, not the whole PDF.',
      fix: `Type that page number in “${settings.pages}” and download the one picture.`,
    },
    {
      problem: 'The tool says the page numbers do not match the PDF.',
      fix: 'The PDF ends before some of the numbers you typed. Use page numbers from 1 up to its last page, which your PDF reader shows.',
    },
    {
      problem: 'The PDF is password-protected.',
      fix: 'Open it with its password, save it as a new PDF without one, and convert the new file. A locked PDF cannot be read here.',
    },
  ],
  faqs: [
    {
      question: 'What DPI should I choose?',
      answer:
        '150 DPI is sharp on screens and in most forms. Choose 300 to print the pages. A higher DPI gives each picture more pixels and more KB.',
    },
    {
      question: 'How are the pictures named?',
      answer:
        'Each picture is named after the tool, its page number, its pixels and its size in KB, so the pages stay in order in any folder.',
    },
    {
      question: 'Can I convert only one page?',
      answer: `Yes. Type its number in “${settings.pages}”, such as 3. Ranges work too, such as 2-4.`,
    },
    {
      question: 'Why does a page say it was drawn at a lower DPI?',
      answer:
        'Phones and browsers can draw pictures only up to a certain size. A very large page at a high DPI would go over it, so that page is drawn at the highest DPI that fits, and the result says so.',
    },
    {
      question: 'Do the pictures state their DPI?',
      answer:
        'Yes. Each JPG states the DPI it was drawn at, which forms that ask for a DPI can read.',
    },
    {
      question: 'Is my PDF uploaded anywhere?',
      answer:
        'No. Your browser draws the pages on your own phone or computer, and the PDF never leaves your device.',
    },
  ],
  sources: [],
});
