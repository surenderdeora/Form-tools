/**
 * Size preset pages of Compress PDF (AGENTS.md §5): each page opens the tool under one limit and
 * says what that limit means for scans and for PDFs made on a computer. Numbers are arithmetic
 * (bytes) or what the tool does (ADR-0058, ADR-0060); no page names an exam or a portal.
 */
import type { ToolContent } from '../types';

export const compressPdfTo100kb: ToolContent = ({ settings }) => ({
  h1: 'Compress PDF to 100 KB',
  title: 'Compress PDF to 100 KB: One-Page Documents for Forms',
  description:
    'Bring a scanned certificate, ID proof or other one-page PDF under 100 KB (1,00,000 bytes) for an online form. Free, private and checked to the byte.',
  answer:
    'Choose the PDF and download a copy of at most 1,00,000 bytes with its pages still readable. The 100 KB limit is already set on this page.',
  intro:
    'One hundred KB suits a document of one or two pages. A PDF made on a computer, such as a certificate you downloaded, is often small already, and saving it again without its hidden extras can be enough. A scanned page is one large picture, so it usually has to be saved again as a smaller picture to fit, and the result says when that happened.',
  howTo: [
    'Choose the PDF, or drop it on the box above. If your document is a photo rather than a PDF, make it a PDF with JPG to PDF, which can keep it under 100 KB too.',
    `“${settings.compressModes.target}” and 100 in “${settings.maxKb}” are already set. If the form also gives a smallest size, type it in “${settings.minKb}”.`,
    'Wait for the size and the line that says whether the PDF meets the limit.',
    'Download the PDF, open it once and zoom in to check that the smallest text can be read.',
  ],
  whyFail: [
    {
      problem: 'A scanned page cannot get under 100 KB.',
      fix: 'The tool stops at the lowest resolution at which ordinary text stays readable and tells you the smallest size it reached. Scan the page again in black and white, crop away empty margins, or check whether the form accepts a larger file.',
    },
    {
      problem: 'The PDF has several pages and the text came out blurry.',
      fix: 'All pages share the 100 KB, so every extra page leaves less room for each one. Keep only the pages the form asks for with the split PDF tool, then compress that file.',
    },
    {
      problem: 'The text can no longer be selected or searched.',
      fix: 'To reach 100 KB the pages were saved as pictures, and the result says so. People can still read them. If the form needs text that can be selected, try the original PDF or ask whether a larger file is allowed.',
    },
    {
      problem: 'The portal rejects the PDF as too small.',
      fix: `Type the form’s smallest size in “${settings.minKb}”. A PDF under it gets filler data that does not change the pages.`,
    },
    {
      problem: 'The PDF is locked with a password.',
      fix: 'Open it with its password, save or print it as a new PDF without one, and compress the new file here.',
    },
  ],
  faqs: [
    {
      question: 'How many bytes is 100 KB?',
      answer:
        'This page counts 100 KB as 1,00,000 bytes, the stricter of the two ways portals count. A portal that counts 1 KB as 1024 bytes allows up to 1,02,400 bytes, so the file passes there too.',
    },
    {
      question: 'Will the text stay readable at 100 KB?',
      answer:
        'For one or two pages, usually yes. The tool first tries to save the PDF without any loss, and when it has to turn pages into pictures it picks the sharpest that fit. Open the download and zoom in to be sure.',
    },
    {
      question: 'Can a PDF of many pages get under 100 KB?',
      answer:
        'Sometimes, when its pages are text made on a computer. Scanned pages share the space, so many of them may not fit. Upload only the pages the form needs, or check whether it allows a larger file.',
    },
    {
      question: 'Do the pages keep their size and order?',
      answer:
        'Yes. Every page keeps its paper size and its place, and a page that was turned in the original is saved the right way up.',
    },
    {
      question: 'Is my document sent anywhere?',
      answer:
        'No. Your browser compresses the PDF on your own phone or computer, so a document such as an ID proof never leaves your device.',
    },
  ],
  sources: [],
});

export const compressPdfTo200kb: ToolContent = ({ settings }) => ({
  h1: 'Compress PDF to 200 KB',
  title: 'Compress PDF to 200 KB: Scans and Marksheets',
  description:
    'Make a scanned PDF of a few pages, such as marksheets or certificates, at most 200 KB for an upload form. Free, and the PDF never leaves your device.',
  answer:
    'Choose your PDF and download a copy of at most 200 KB, which is 2,00,000 bytes, with every page kept in order.',
  intro:
    'Two hundred KB is room for a few scanned pages at a resolution that is easy to read on a screen. When several documents must go up as one file, such as the marksheets of different years, join them first with merge PDF and then bring the single file under 200 KB here. The order you give when merging is the order the reviewer sees.',
  howTo: [
    'If you have several PDFs, join them in the right order with the merge PDF tool first.',
    'Choose the PDF, or drop it on the box above.',
    `Keep “${settings.maxKb}” at 200, and type a smallest size in “${settings.minKb}” only if the form gives one.`,
    'Check the line under the result, then download the PDF and upload it.',
  ],
  whyFail: [
    {
      problem: 'The pages look fine on your phone but blurry on the portal.',
      fix: 'Zoom in on the download before uploading. If the text is soft, upload fewer pages per file, or scan the pages again in black and white, which leaves more of the 200 KB for each page.',
    },
    {
      problem: 'The pages are in the wrong order.',
      fix: 'The tool keeps the order of the PDF you choose. Put the files in the right order with merge PDF, or take pages out with split PDF, and compress the result.',
    },
    {
      problem: 'The result says the pages were saved as pictures.',
      fix: 'Scanned pages are pictures already, so to get smaller they are saved again at a lower resolution. Text made on a computer also becomes a picture this way; it stays readable but can no longer be selected.',
    },
    {
      problem: 'The portal says the digital signature is not valid.',
      fix: 'A digitally signed PDF loses its signature as soon as any byte changes, so any compressed copy breaks it. If the portal checks signatures, upload the original signed file.',
    },
  ],
  faqs: [
    {
      question: 'How many pages fit in 200 KB?',
      answer:
        'It depends on what is on them. Pages of text made on a computer take little space, so many fit; a scanned page with photos or stamps takes far more. The tool keeps the pages as sharp as the limit allows.',
    },
    {
      question: 'Should I scan at 300 DPI or 150 DPI?',
      answer:
        'For a form upload, 150 DPI is usually enough to read normal print and makes a smaller file. If the scan has more detail than 200 KB can hold, the tool lowers the resolution anyway.',
    },
    {
      question: 'Is 200 KB counted as 2,00,000 bytes here?',
      answer:
        'Yes. That is the stricter reading, so the PDF also passes a portal that counts 1 KB as 1024 bytes and would accept up to 2,04,800 bytes.',
    },
    {
      question: 'Does compressing change what the pages show?',
      answer:
        'No. Text, stamps, photos and signatures stay where they are. Only the resolution of the pictures may be lower, and nothing is added or removed.',
    },
    {
      question: 'Can I compress several PDFs to 200 KB each?',
      answer:
        'Yes, one after another. After the first download, choose “Process another file” and then the next PDF; the limit stays set.',
    },
  ],
  sources: [],
});

export const compressPdfTo500kb: ToolContent = ({ settings }) => ({
  h1: 'Compress PDF to 500 KB',
  title: 'Compress PDF to 500 KB: Multi-Page Forms and Scans',
  description:
    'Bring a PDF of many pages, such as a filled form or a set of scanned documents, under 500 KB with the text still sharp. Free and private.',
  answer:
    'Choose your PDF and download a copy of at most 500 KB, keeping every page sharp enough to read.',
  intro:
    'At 500 KB a PDF can hold many pages of scans, or a document made on a computer with photos in it. A PDF from a computer often fits after the hidden extras are removed, so its text stays selectable. A long scan is brought under the limit by saving its pages as pictures again, page by page, which can take a little while on a phone; the bar shows how far it is.',
  howTo: [
    'Choose the PDF, or drop it on the box above.',
    `“${settings.maxKb}” is already 500. Lower it if your form allows less, or type a smallest size in “${settings.minKb}”.`,
    'Wait while the pages are processed. A long scan takes longer, and you can cancel at any time.',
    'Check the size and the number of pages in the result, then download the PDF.',
  ],
  whyFail: [
    {
      problem: 'The PDF hardly got smaller.',
      fix: 'Then it was already close to its smallest without losing detail. If it is still over 500 KB, its pages are saved as pictures; if it is under, it is ready to upload.',
    },
    {
      problem: 'Processing takes a long time on your phone.',
      fix: 'Every page is drawn and then saved several times at different sizes to find the sharpest version that fits. For a very long document, use a computer, or split it into parts and compress each one.',
    },
    {
      problem: 'The tool says the PDF cannot get under 500 KB.',
      fix: 'The message gives the smallest size it reached. Split the PDF into parts with the split PDF tool and upload each part, if the form allows several files.',
    },
    {
      problem: 'Some pages are sideways in the new PDF.',
      fix: 'Pages are saved the way the original shows them. If a page was scanned sideways, it stays sideways; scan it again the right way up, or rotate it in your PDF reader and save before compressing.',
    },
  ],
  faqs: [
    {
      question: 'Will my PDF still have selectable text?',
      answer:
        'If it fits 500 KB without turning pages into pictures, yes. If pages had to be saved as pictures, the result says so, and that text can be read but not selected.',
    },
    {
      question: 'Does the tool remove pages to save space?',
      answer:
        'No. Every page stays, in the same order. The result shows the page count, so you can check it before uploading.',
    },
    {
      question: 'How exact is the 500 KB limit?',
      answer:
        'The file is at most 5,00,000 bytes, which passes whether the portal counts 1 KB as 1000 or 1024 bytes. The exact bytes show under the result.',
    },
    {
      question: 'What happens to forms I filled in?',
      answer:
        'The answers you typed are kept on the pages. In a PDF that has to become pictures, they are printed into the page and can no longer be edited.',
    },
    {
      question: 'Is it safe for personal documents?',
      answer:
        'Yes. The PDF is compressed by your browser on your own device and is never uploaded, so nobody else sees it.',
    },
  ],
  sources: [],
});

export const compressPdfTo1mb: ToolContent = ({ settings }) => ({
  h1: 'Compress PDF to 1 MB',
  title: 'Compress PDF to 1 MB: Long Documents and Email',
  description:
    'Shrink a large PDF to at most 1 MB for upload limits and email attachments, often without losing any quality. Free, and nothing leaves your device.',
  answer:
    'Choose your PDF and download a copy of at most 1 MB, which this page counts as 1000 KB, or 10,00,000 bytes.',
  intro:
    'A limit of 1 MB leaves room for long documents. Some PDFs that are larger than 1 MB carry things a reader never sees, such as earlier versions of edited pages, and fit once those are gone, with their text still selectable. Long scans and PDFs full of photos are saved again as pictures, as sharp as 1 MB allows.',
  howTo: [
    'Choose the PDF, or drop it on the box above.',
    `“${settings.maxKb}” is already 1000, which is 1 MB.`,
    `If you only want to remove what the PDF does not need, choose “${settings.compressModes.lossless}” under “${settings.compressMode}” instead.`,
    'Download the PDF once the line under the result says it meets the limit.',
  ],
  whyFail: [
    {
      problem: 'The portal says the file is over 1 MB though your phone shows 1 MB.',
      fix: 'Phones round sizes, and some count 1 MB as 10,48,576 bytes. The PDF from this page is at most 10,00,000 bytes, which passes either way.',
    },
    {
      problem: 'An email with the PDF still bounces.',
      fix: 'Email limits apply to all attachments together and grow when the mail is sent. Leave room: lower the limit here if you attach several files.',
    },
    {
      problem: 'A PDF of photos lost detail.',
      fix: 'Photos take most of the space in a PDF, so they are the first to get smaller. If you need them sharp, send them as separate image files, or ask whether the form accepts a larger PDF.',
    },
  ],
  faqs: [
    {
      question: 'Is 1 MB 1000 KB or 1024 KB?',
      answer:
        'Both are used. This page takes the stricter reading, 1000 KB of 1000 bytes, so the PDF passes a limit of 1 MB however it is counted.',
    },
    {
      question: 'Can a 10 MB PDF get under 1 MB?',
      answer:
        'Often, when its size comes from scans or photos: those are saved again at a lower resolution. If the tool cannot reach 1 MB, it tells you the smallest size it reached.',
    },
    {
      question: 'Will links in the PDF still work?',
      answer:
        'When the PDF fits without becoming pictures, its links keep working. Pages saved as pictures keep their look, but their links no longer work.',
    },
    {
      question: 'Why does the result say the pages are pictures now?',
      answer:
        'Saving pages as pictures is how scanned or photo-heavy PDFs get small. The result says so because text on those pages can no longer be selected or searched.',
    },
    {
      question: 'Does compressing work on a phone?',
      answer:
        'Yes, in the browser of a recent Android phone or iPhone. Long documents take longer on a phone, and the bar shows the progress.',
    },
  ],
  sources: [],
});
