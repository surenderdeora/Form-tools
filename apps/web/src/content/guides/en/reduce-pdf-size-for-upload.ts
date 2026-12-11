import { IBPS_PO_NOTICE } from '../sources';
import type { GuideContentFactory } from '../types';

export const reducePdfSizeForUpload: GuideContentFactory = ({ settings }) => ({
  title: 'How to Reduce PDF Size for an Online Form Upload',
  description:
    'Compress the PDF without losing quality first. Still too big? Compress it to the KB limit, scan it again at a lower DPI, or send only the pages asked for.',
  h1: 'How to reduce a PDF’s size for an online form',
  lastReviewed: '2026-12-11',
  sources: [IBPS_PO_NOTICE.en],
  bodyMarkdown: `Open [compress PDF](/compress-pdf) and choose your file. With “${settings.compressModes.lossless}” it saves the PDF again without changing how any page looks. If the file is still over your form’s limit, choose “${settings.compressModes.target}” and type the limit: the tool then saves the pages as pictures small enough to fit. The PDF never leaves your device.

## Why a PDF is too big {#why-big}

- **Scanned pages are pictures.** A scanner or a phone set to a high resolution and full colour makes each page hundreds of KB.
- **Photos keep their full size.** A PDF made from phone photos holds every photo with all its pixels.
- **Leftover data.** Some PDFs carry earlier versions of the document, small preview pictures of the pages and details about the program that made them.

## Step 1: compress without losing quality {#lossless}

Choose your PDF in [compress PDF](/compress-pdf) and keep “${settings.compressModes.lossless}”. The tool removes the leftover data and stores the rest more tightly. Every page looks exactly the same, and its text can still be selected. How much this saves depends on the file: a scanned PDF usually gets only a little smaller, because its pages are pictures already.

## Step 2: compress to the form’s limit {#size-limit}

Choose “${settings.compressModes.target}” and type the limit in “${settings.maxKb}”, such as 500 for 500 KB. When the PDF cannot fit as it is, the tool saves each page as a picture, with the sharpest pages that still fit the limit. The result tells you what changed: the text can no longer be selected or searched, and links in the PDF stop working. For a scanned certificate this makes no difference, because its text was a picture already.

If the limit is too small for readable pages, the tool says so and gives the smallest size it reached, instead of an unreadable file. Then try the next steps.

## Step 3: scan the pages again {#rescan}

When even the smallest readable file is too big, the scan itself holds too much. Scan the document again:

- at a lower resolution, such as 200 DPI instead of 600, unless your notice sets a minimum;
- in grey or black and white instead of colour, if your notice allows it;
- with only the pages the form asks for.

The IBPS PO/MT-XVI notice, for example, asks for each certificate as a PDF of A4 pages of at most 500 KB, and for a larger scan it suggests changing the scanner’s DPI and number of colours.

If you photograph the pages with your phone instead, [JPG to PDF](/jpg-to-pdf) turns the photos into one PDF: choose “${settings.pageSizes.a4}” in “${settings.pageSize}” and type the limit in “${settings.maxKb}”, and it makes the pages only as small as the limit needs.

## Step 4: upload only the pages asked for {#split}

A form that asks for one certificate does not need a 20-page file. [Split PDF](/split-pdf) keeps only the pages you type, such as 1-2, in a new, smaller PDF. If a form wants several documents in one file, [merge PDF](/merge-pdf) puts them together; then compress the merged file.

## Before you upload {#before-upload}

- Open the new PDF and zoom in on every page: the text must stay readable. Notices such as IBPS’s ask for documents that are clear and readable.
- A PDF with a password cannot be compressed. Open it, print or save it as a new PDF without the password, and use that copy.
- A digital signature stops being valid when any tool changes the PDF, and the result tells you when your file had one. If a portal checks the signature, upload the original file.
`,
});
