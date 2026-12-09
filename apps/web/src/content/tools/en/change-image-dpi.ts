import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const changeImageDpi: ToolContent = ({ settings }) => ({
  h1: 'Change image DPI',
  title: 'Change Image DPI to 300 or 200 Without Resizing',
  description:
    'Set the DPI of a JPG or PNG to 300, 200 or any number a form asks for. The pixels and the quality stay exactly the same. Free and private.',
  answer:
    'Choose your images, type the DPI the form asks for, such as 300, and download the files: JPG and PNG keep every pixel, and only the DPI written in the file changes.',
  howTo: [
    `Choose the photos or scans, or drop them on the box above. You can add up to ${String(TOOL_QUEUE_MAX_FILES)} at once.`,
    `Type the DPI in “${settings.dpi}”. The tool starts at 300.`,
    'Check that the green line shows the new DPI, then download each file, or all of them together in a ZIP file.',
  ],
  whyFail: [
    {
      problem: 'The portal still says the DPI is wrong.',
      fix: 'Check that you uploaded the new file: its name starts with change-image-dpi. If the portal also names a size in pixels, check that too with the image size checker.',
    },
    {
      problem: 'The photo looks exactly the same after the change.',
      fix: 'That is expected. DPI only says how large the picture prints; it adds no pixels, so the photo does not get sharper or larger on screen.',
    },
    {
      problem: 'The form asks for a size in cm or mm at a given DPI.',
      fix: `Use the photo resizer: choose centimetres or millimetres in “${settings.unit}”, type the size and the DPI, and it sets the pixels to match.`,
    },
    {
      problem: 'A WebP or HEIC photo came back as a JPG.',
      fix: 'In this tool only JPG and PNG files can store a DPI, so photos in other formats are saved as JPG with the DPI you chose.',
    },
  ],
  faqs: [
    {
      question: 'What is DPI?',
      answer:
        'Dots per inch: a number stored in the image file that says how many pixels fill one inch when the picture is printed. It does not change how the picture looks on a screen.',
    },
    {
      question: 'Does changing the DPI reduce the quality?',
      answer:
        'No. For JPG and PNG files the tool writes only the new number into the file and copies the picture data unchanged, so every pixel stays the same.',
    },
    {
      question: 'Which DPI should I choose?',
      answer:
        'Use the number in the official notification or on the form. The tool starts at 300 only so that it works straight away.',
    },
    {
      question: 'Will the file size in KB change?',
      answer:
        'Hardly. Only the few bytes that store the DPI change, and hidden details such as the location and the camera model are removed, which can make the file a little smaller.',
    },
    {
      question: 'Can I change the DPI of many images at once?',
      answer: `Yes. Add up to ${String(TOOL_QUEUE_MAX_FILES)} images, then download them one by one or together in a ZIP file.`,
    },
    {
      question: 'Are my photos uploaded to change the DPI?',
      answer:
        'No. The DPI is changed by your browser on your own device, and the files never leave it.',
    },
  ],
  sources: [],
});
