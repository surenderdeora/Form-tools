import type { ToolContent } from '../types';

export const increaseImageSizeKb: ToolContent = ({ settings }) => ({
  h1: 'Increase image size in KB',
  title: 'Increase Image Size in KB for Online Forms, Free',
  description:
    'Raise a photo or signature from a few KB to the minimum a form needs, such as 20 KB, without changing how it looks. Free, private and works on phones.',
  answer:
    'Choose the image, type the smallest and the largest size the form accepts, and download a JPG that lands inside that range.',
  howTo: [
    'Choose the photo or signature that the portal says is too small, or drop it on the box above.',
    `Type the smallest size the form allows in “${settings.minKb}” and the largest in “${settings.maxKb}”. The tool starts at 20 to 50 KB.`,
    'Leave width and height empty to keep the pixels. If the form also asks for pixels, type them as well.',
    'Check that the green line confirms the size range, then download the JPG and upload it.',
  ],
  whyFail: [
    {
      problem: 'The portal says the file is below the minimum size.',
      fix: `Type that minimum in “${settings.minKb}”. The tool keeps at least that many KB even for portals that count 1 KB as 1024 bytes, so 20 KB means at least 20,480 bytes.`,
    },
    {
      problem: 'Saving the file again in another app barely changed its size.',
      fix: 'Many apps save at one fixed quality. This tool searches for the quality that lands inside your range and checks the result to the byte.',
    },
    {
      problem: 'The size is right now, but the portal still rejects the file.',
      fix: 'A form can also limit the pixels and the format. Type the pixels it asks for, keep JPG, and check every part of the green line before you upload.',
    },
    {
      problem: 'A PNG or WebP file stays below the minimum.',
      fix: `Choose JPG in “${settings.format}”. Only a JPG can hold the extra data that brings a very plain picture up to the minimum.`,
    },
  ],
  faqs: [
    {
      question: 'Does increasing the KB make the photo better?',
      answer:
        'No. A larger file can hold more detail, but it cannot add detail the photo never had. The aim is only to pass the minimum size check of the form.',
    },
    {
      question: 'How does the tool make a file bigger?',
      answer: `It raises the JPG quality first. If that is still too small, it adds pixels, because “${settings.allowUpscale}” is on here. As a last step it adds a comment section that image viewers and portals ignore.`,
    },
    {
      question: 'Will the extra data change my picture?',
      answer:
        'No. The comment section sits inside the JPG file but is not part of the picture, so the photo looks exactly the same.',
    },
    {
      question: 'Why are signatures often too small in KB?',
      answer:
        'A signature is mostly plain white paper, which takes very little space in a JPG. For a clean white background as well, use the signature resizer first, then raise its size here if needed.',
    },
    {
      question: 'Is my image uploaded to make it bigger?',
      answer:
        'No. Everything happens in your browser on your own device, so the image is never sent anywhere.',
    },
    {
      question: 'Why is the result not exactly the minimum size?',
      answer:
        'The tool aims for a size inside your range, not one exact number. Any size between the minimum and the maximum passes the check, and the result card shows the exact bytes.',
    },
  ],
  sources: [],
});
