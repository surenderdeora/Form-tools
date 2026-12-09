import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const imageSizeChecker: ToolContent = ({ settings }) => ({
  h1: 'Image size checker',
  title: 'Image Size Checker: See KB, Pixels and DPI of a Photo',
  description:
    'See a photo’s exact size in KB and bytes, its pixels, DPI and format, and check them against the limits of a form before you upload it. Free and private.',
  answer:
    'Choose a photo to see its exact size in KB and bytes, its pixels, DPI and format, then type what the form asks for and a green or amber line tells you whether the file passes.',
  howTo: [
    'Choose one or more photos, or drop them on the box above. The checker reads each file at once and shows its size, pixels, DPI and format.',
    `Under “${settings.checkTitle}”, type the limits from the official notification: the size in KB, the width and height, the DPI and the format. Leave out anything the form does not mention.`,
    'Read the line under the facts: green means the file meets every limit you typed, and amber lists the limits it misses.',
    'If a limit is missed, use the button under the result. It opens the tool that fixes the file, with the same limits filled in.',
  ],
  whyFail: [
    {
      problem: 'The portal rejects a file that your phone shows as under the limit.',
      fix: 'Phones round sizes, and portals count 1 KB as 1000 or as 1024 bytes. The checker shows the exact bytes and says when a file passes only one way of counting, so you can make it fit both.',
    },
    {
      problem: 'The portal says the photo has the wrong dimensions.',
      fix: `Type the width and height the form asks for. If it gives them in cm or mm, choose that unit in “${settings.unit}” and type the form’s DPI, and the checker works out the pixels.`,
    },
    {
      problem: 'The photo appears sideways on the portal.',
      fix: 'Some phones store photos sideways with a note that turns them upright, and some portals ignore that note. The checker says when a photo is stored this way. The image tools on this site save photos upright.',
    },
    {
      problem: 'The form asks for a DPI, but the checker finds none in the file.',
      fix: 'The file does not state a DPI. Change Image DPI writes the number the form asks for into a JPG or PNG without changing a single pixel.',
    },
    {
      problem: 'The form accepts only JPG, but the photo is a PNG, WebP or HEIC file.',
      fix: `Choose JPG in “${settings.format}” to check it, then save the photo as JPG with the image converter. JPG and JPEG are the same format.`,
    },
  ],
  faqs: [
    {
      question: 'Is my photo uploaded to check it?',
      answer:
        'No. Your browser reads the file on your own phone or computer. It is never sent to a server, so nobody else can see it.',
    },
    {
      question: 'Why does the checker show both KB and bytes?',
      answer:
        'Forms count 1 KB as 1000 or as 1024 bytes and rarely say which. A file passes here only when it fits both ways of counting: a maximum is counted with 1000 bytes per KB and a minimum with 1024.',
    },
    {
      question: 'What is DPI, and why does my photo have none?',
      answer:
        'DPI is a number stored in the file that says how many pixels make one printed inch. Some files do not state one at all. It does not change how the picture looks on a screen.',
    },
    {
      question: 'Can I check HEIC photos from an iPhone?',
      answer:
        'Yes. The checker reads the size, pixels and format of a HEIC photo from the file itself, even in browsers that cannot show it. If the form asks for JPG, share the photo as JPG, or choose Most Compatible under Settings › Camera › Formats so that new photos are saved as JPG.',
    },
    {
      question: 'Does the checker change my photo?',
      answer:
        'No. It only reads the file. To change it, use the button under the result, which opens the tool that fixes what the check found.',
    },
    {
      question: 'Can I check many photos at once?',
      answer: `Yes. Add up to ${String(TOOL_QUEUE_MAX_FILES)} photos. Each one is checked against the same limits, and each result has its own button to fix what it misses.`,
    },
    {
      question: 'Where do I find the limits to type in?',
      answer:
        'In the official notification or on the application form, usually where it explains how to upload the photo and signature. Type only what it says, and leave the other fields empty.',
    },
  ],
  sources: [],
});
