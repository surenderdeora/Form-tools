import { IBPS_PO_NOTICE } from '../sources';
import type { GuideContentFactory } from '../types';

export const whyFormUploadsGetRejected: GuideContentFactory = () => ({
  title: 'Why Form Uploads Get Rejected: a Fix for Each Error',
  description:
    'Online forms check five things in a photo, signature or PDF: KB, pixels, format, clarity and what it shows. Find your error and fix it in a minute.',
  h1: 'Why online form uploads get rejected, and how to fix each one',
  lastReviewed: '2026-12-11',
  sources: [IBPS_PO_NOTICE.en],
  bodyMarkdown: `Online forms check five things in an upload: the file size in KB, the width and height in pixels, the file format, how clear the picture is, and rules about what it shows. Find the message you got below and apply its fix. The tools linked here work inside your browser, so your files never leave your device.

| What the form says | Where to look |
| --- | --- |
| File too large, or more than 50 KB | [The file is too big](#too-big) |
| File too small, or less than 20 KB | [The file is too small](#too-small) |
| Invalid dimensions | [Wrong width and height](#wrong-pixels) |
| Invalid file type | [Wrong file format](#wrong-format) |
| Rejected after you applied | [Unclear picture](#unclear) and [rules about the picture](#content-rules) |

## The file is too big {#too-big}

Every form sets a largest file size, such as 50 KB for a photo or 500 KB for a PDF. A photo straight from a phone camera is usually a few MB, which is thousands of KB, so it has to be made smaller first.

Open [resize image to KB](/resize-image-to-kb), type the limit and download the new file. The tool lowers the JPG quality only as far as the picture stays clear, then makes the picture smaller in pixels if it still does not fit. For a PDF, use [compress PDF](/compress-pdf).

Some portals count 1 KB as 1000 bytes and others as 1024 bytes. The tools on this site keep your file under the limit counted the strict way, so it passes either way.

## The file is too small {#too-small}

Some forms also set a smallest size, such as 20 KB. A file under it is refused even when the picture looks fine.

The [increase image size](/increase-image-size-kb) tool brings the file up into the range without changing what it shows. If the picture itself is tiny or blurred, take or scan it again instead: adding bytes does not add detail.

## Wrong width and height in pixels {#wrong-pixels}

Pixels are the dots that make up a picture, counted across and down. A form may ask for an exact size, such as 200 × 230 pixels for a photo or 140 × 60 pixels for a signature.

The [photo resizer](/photo-resizer) and the [signature resizer](/signature-resizer) make exactly the pixels you type and keep the file inside the KB range at the same time. If your picture has a different shape from the one the form asks for, [crop it](/crop-image) first, so your face or signature is not squeezed.

## Wrong file format {#wrong-format}

Most forms accept only JPG (also written JPEG) for pictures and PDF for documents. iPhones save photos as HEIC unless the camera is set otherwise, and screenshots are often PNG.

Convert the file with the [image converter](/image-converter). Renaming a file from .heic or .png to .jpg does not change what is inside it, and the portal can still tell.

## The picture is unclear, smudged or dark {#unclear}

A portal may accept the file, and the application can still be rejected later if the face, signature or thumb impression cannot be read. The IBPS notice for the PO/MT-XVI recruitment, for example, says an application may be rejected when the photo, signature, left thumb impression or handwritten declaration is unclear or smudged.

- Take photos in daylight, facing a window, without flash.
- Hold the phone straight above a signature, so the paper does not look slanted.
- Start from a clear, large picture and let the tool make it smaller. Making a picture smaller keeps it sharp; enlarging a tiny one makes it blurry.

## A rule about the picture was broken {#content-rules}

Notices also say what the picture must show. These rules come up often:

- **Background:** a light-coloured wall behind you, often white.
- **Face:** looking straight at the camera, without a cap or dark glasses.
- **Signature:** your usual signature in black ink on white paper. Some notices, such as IBPS’s, do not accept a signature in capital letters, and the signature you make at the exam has to match the one you uploaded.
- **Right place:** the photo uploaded as the photo and the signature as the signature.

Each exam has its own notice. Read its section on scanning and uploading documents before you start, because those are the rules the portal and the people checking it follow.

## Check your file before you upload {#check}

Open the [image size checker](/image-size-checker) and choose your file. It shows the size in KB and in exact bytes, the pixels, the DPI and the format, and tells you which one does not match the numbers you enter. To understand each number, read [KB, pixels and DPI explained](/guides/kb-pixels-and-dpi).
`,
});
