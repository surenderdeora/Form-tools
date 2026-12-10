/**
 * Size preset pages of Resize Image to KB (AGENTS.md §5): each page starts the tool at one limit
 * and says what that limit means in practice. Numbers are arithmetic (bytes, pixels at a DPI) or
 * what the tool does; no page names an exam, because requirements come from notifications.
 */
import { TOOL_QUEUE_MAX_FILES } from '@formtools/shared/constants';
import type { ToolContent } from '../types';

export const resizeImageTo10kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 10 KB',
  title: 'Resize Image to 10 KB: Signature or Photo Under 10 KB',
  description:
    'Bring a signature, thumb impression or small photo under 10 KB (10,000 bytes) for an online form. Free, works on phones, and nothing is uploaded.',
  answer:
    'Choose your image and download a JPG of at most 10 KB, which is 10,000 bytes. The limit is already set on this page.',
  intro:
    'Ten KB is a very small limit that suits a signature or a thumb impression better than a photo. Dark ink on white paper takes very little space, so a signature usually fits with room to spare. A photo of a face can fit too, but only at a small number of pixels, so crop it close to the face first and keep the background plain.',
  howTo: [
    'Choose the image, or drop it on the box above. A signature or thumb impression works best on plain white paper.',
    `Keep “${settings.maxKb}” at 10. If the form gives a smallest size too, such as 5 KB, type it in “${settings.minKb}”.`,
    `If the form gives exact pixels, type them in “${settings.width}” and “${settings.height}”. Otherwise leave both empty and the tool keeps as many pixels as fit in 10 KB.`,
    'Check that the green line under the result says the file meets the limit, then download it.',
  ],
  whyFail: [
    {
      problem: 'A photo of a face looks blocky at 10 KB.',
      fix: 'Crop it close to the face with the crop image tool first, so the 10 KB go to the face and not to the background. A plain, light background also leaves more room for the face.',
    },
    {
      problem: 'The signature has a grey or shadowed background.',
      fix: 'Grey paper and shadows take space and look untidy. Use the signature resizer, which turns the paper pure white and trims the empty space before it resizes.',
    },
    {
      problem: 'The tool says it cannot reach 10 KB at the pixels you typed.',
      fix: `With “${settings.lockDimensions}” on, the tool can only lower the quality. Check the pixels in the notification, or turn it off under “${settings.advanced}” if the form sets only a size in KB.`,
    },
    {
      problem: 'The portal rejects the file as too small.',
      fix: `Type the form’s smallest size in “${settings.minKb}”. The tool then keeps the file between the two limits.`,
    },
  ],
  faqs: [
    {
      question: 'How many bytes is 10 KB?',
      answer:
        'This page counts 10 KB as 10,000 bytes, the stricter of the two ways portals count. A file this size also passes a portal that counts 1 KB as 1024 bytes, which would allow up to 10,240 bytes.',
    },
    {
      question: 'Is 10 KB enough for a photo?',
      answer:
        'Only for a small one, such as a face cropped tightly at a few hundred pixels or less. If the form allows more KB for the photo, use more: the extra space keeps the face sharp.',
    },
    {
      question: 'Can a thumb impression be resized here?',
      answer:
        'Yes. Press your thumb with ink on white paper, photograph it straight from above in good light, and choose the photo here. Crop away the rest of the paper first if the form asks for the impression only.',
    },
    {
      question: 'Why did my image get fewer pixels?',
      answer:
        'When the width and height are empty, the tool lowers the quality only as far as the picture stays clear, then uses fewer pixels until the file fits 10 KB. Type the pixels the form asks for to keep them.',
    },
    {
      question: 'Does the tool keep the location and camera details?',
      answer:
        'No. They are removed from the new file, which also saves a few bytes. Only the picture itself is kept.',
    },
  ],
  sources: [],
});

export const resizeImageTo20kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 20 KB',
  title: 'Resize Image to 20 KB: Photo Under 20 KB Online',
  description:
    'Make a photo or signature at most 20 KB (20,000 bytes), or between two limits such as 10–20 KB. Free, private, and checked to the exact byte.',
  answer:
    'Choose a photo and download a JPG of at most 20 KB, checked to the byte. Add a smallest size if your form gives a range.',
  intro:
    'A limit of 20 KB is tight for a photo and roomy for a signature. A form may give it as a range, such as “10 KB to 20 KB”, and a file outside either end is rejected. This page keeps the file at most 20,000 bytes; type the lower limit too and it will stay above that as well.',
  howTo: [
    'Choose your photo or signature, or drop it on the box above.',
    `“${settings.maxKb}” is already 20. If the form gives a range, type its lower end in “${settings.minKb}”, such as 10.`,
    `Type the pixels from the notification in “${settings.width}” and “${settings.height}” if it gives them. A photo shaped differently is cropped to fill them.`,
    'Look at the preview to check the face is clear, then download the JPG.',
  ],
  whyFail: [
    {
      problem: 'The portal says the file must be at least 10 KB.',
      fix: `Type 10 in “${settings.minKb}”. If the picture is too simple to reach 10 KB, the tool raises the quality and then adds filler data that does not change the picture.`,
    },
    {
      problem: 'The face is not clear enough at 20 KB.',
      fix: 'Crop the photo so the face fills most of it, with a little space above the head. Pixels spent on the background are taken away from the face.',
    },
    {
      problem: 'The photo is sideways or upside down after uploading.',
      fix: 'Phones store the way they were held as a note in the file, which some portals ignore. The tool turns the pixels the right way up, so the new file shows correctly everywhere.',
    },
    {
      problem: 'The portal asks for JPG, and your photo is HEIC or PNG.',
      fix: `Keep “${settings.format}” on JPG. The tool reads the photo and saves a JPG, which also passes a rule asking for JPEG.`,
    },
  ],
  faqs: [
    {
      question: 'What does “between 10 KB and 20 KB” mean here?',
      answer:
        'The file must be at least 10 KB and at most 20 KB. This page makes it at least 10,240 bytes and at most 20,000 bytes, so it passes whether the portal counts 1 KB as 1000 or 1024 bytes.',
    },
    {
      question: 'Will the photo lose quality?',
      answer:
        'A little, because 20 KB holds less detail than a phone photo. The tool keeps the highest quality that fits, so the result is as clear as 20 KB allows.',
    },
    {
      question: 'Can I resize a signature to 20 KB here?',
      answer:
        'Yes. For a signature photographed on paper, the signature resizer is better: it whitens the paper and trims the space around the ink first.',
    },
    {
      question: 'Why is the file smaller than 20 KB?',
      answer:
        'The tool aims just under the limit but never over it. When a picture is simple, its best quality already fits in less space, so the file can be well under 20 KB.',
    },
    {
      question: 'Can I make several photos 20 KB at once?',
      answer: `Yes. Add up to ${String(TOOL_QUEUE_MAX_FILES)} images. Each one gets the same limits, and you can download them one by one or together as a ZIP file.`,
    },
  ],
  sources: [],
});

export const resizeImageTo30kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 30 KB',
  title: 'Resize Image to 30 KB: Fits 1000 and 1024 Byte KB',
  description:
    'Make a photo at most 30 KB that portals accept whether they count 1 KB as 1000 or 1024 bytes. Free, private, and checked to the exact byte.',
  answer:
    'Choose a photo and download a JPG of at most 30,000 bytes, which passes a 30 KB limit however the portal counts a KB.',
  intro:
    'A file that your computer calls 30 KB can still be rejected by a 30 KB limit. Windows counts 1 KB as 1024 bytes and rounds up, so a file of 30,500 bytes shows as 30 KB there, while a portal that counts 1 KB as 1000 bytes sees 30.5 KB. This page keeps the file at most 30,000 bytes, so both readings agree that it fits.',
  howTo: [
    'Choose your photo, or drop it on the box above.',
    `Keep “${settings.maxKb}” at 30, and type the form’s smallest size in “${settings.minKb}” if it gives one.`,
    'Leave the width and height empty to keep the photo’s shape, or type the pixels the notification gives.',
    'Read the exact bytes in the result, then download the file.',
  ],
  whyFail: [
    {
      problem: 'The portal rejects a file that your computer shows as 30 KB.',
      fix: 'Your computer and the portal count KB differently. Make the file here: it stays at most 30,000 bytes, which fits both ways of counting.',
    },
    {
      problem: 'The form gives the size in cm, such as 3.5 × 4.5 cm.',
      fix: `Choose centimetres in “${settings.unit}” and type the size, then the DPI from the form in the field that appears. At 300 DPI, 3.5 × 4.5 cm is 413 × 531 pixels.`,
    },
    {
      problem: 'The photo was cropped in the wrong place.',
      fix: 'When the pixels you type have another shape, the tool crops from the middle. Crop the photo yourself first with the crop image tool to choose what stays.',
    },
  ],
  faqs: [
    {
      question: 'Is 30 KB the same as 30,000 bytes?',
      answer:
        'It depends on who counts. Some systems use 1000 bytes per KB and some 1024, so 30 KB is either 30,000 or 30,720 bytes. A file of at most 30,000 bytes passes both.',
    },
    {
      question: 'How do I see the exact size of my file?',
      answer:
        'The result here shows it in bytes. On a computer you can also open the file’s properties, where the size is listed in bytes next to the rounded KB.',
    },
    {
      question: 'Can I keep the photo at 300 DPI?',
      answer: `Yes. Type 300 in “${settings.dpi}” under “${settings.advanced}”. The DPI is written into the file and does not change its pixels or its KB.`,
    },
    {
      question: 'Is my photo sent to a server to resize it?',
      answer:
        'No. It is resized by your browser on your own device and never uploaded, so nobody else sees it.',
    },
    {
      question: 'What if the form asks for 30 KB to 50 KB?',
      answer: `Type 50 in “${settings.maxKb}” and 30 in “${settings.minKb}”. The file is then kept between 30,720 and 50,000 bytes.`,
    },
  ],
  sources: [],
});

export const resizeImageTo50kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 50 KB',
  title: 'Resize Image to 50 KB: Phone Photo Under 50 KB',
  description:
    'Turn a phone photo of several MB into a sharp JPG under 50 KB for a form upload. Free, made for phones, and the photo stays on your device.',
  answer:
    'Choose a photo from your phone or computer and download a JPG of at most 50 KB, with as much detail as that size can hold.',
  intro:
    'Photos from a phone camera are often several MB, dozens of times a 50 KB limit. Most of that is pixels a form does not need. The tool lowers the JPG quality only as far as the picture stays clear, then the number of pixels, so a face cropped well stays clear at 50 KB.',
  howTo: [
    'Choose the photo, or drop it on the box above. On a phone you can also take a new one.',
    `“${settings.maxKb}” is already 50. Type a smallest size in “${settings.minKb}” if the form gives one, such as 20.`,
    `If the notification gives pixels, type them in “${settings.width}” and “${settings.height}”.`,
    'Check the preview and the green line, then download the photo and upload it.',
  ],
  whyFail: [
    {
      problem: 'The upload button does nothing, or says the file is too large.',
      fix: 'Your original photo is probably several MB. Upload the file you downloaded from this page instead: its name ends in its size, such as “48kb.jpg”.',
    },
    {
      problem: 'The photo is blurry after shrinking.',
      fix: 'Crop it first so the face fills most of the picture, and start from the original photo rather than one sent through a chat app, which has already lost detail.',
    },
    {
      problem: 'The background makes the file too large.',
      fix: 'Busy backgrounds, such as patterned walls or leaves, take many bytes. Take the photo against a plain, light wall.',
    },
    {
      problem: 'The portal needs exact pixels as well as KB.',
      fix: `Type the pixels and open “${settings.advanced}”: with “${settings.lockDimensions}” on, the tool reaches 50 KB by lowering only the quality.`,
    },
  ],
  faqs: [
    {
      question: 'Can a photo of several MB really get under 50 KB?',
      answer:
        'Yes. A form needs far fewer pixels than a phone camera takes, so most of the size goes once the picture is made smaller and saved as a JPG of the right quality.',
    },
    {
      question: 'Does it use much mobile data?',
      answer:
        'Only for this page and the tool itself. Your photo is resized on your device and never sent, so even a photo of several MB costs no data to resize.',
    },
    {
      question: 'What happens if my photo is already under 50 KB?',
      answer:
        'It is still saved again as a clean JPG of at most 50 KB, turned the right way up and without location details. The result says whether it meets the limit.',
    },
    {
      question: 'Should I use the photo resizer instead?',
      answer:
        'Use the photo resizer when the form gives exact pixels as well as KB. Use this page when the form only says “under 50 KB”.',
    },
    {
      question: 'Which file name does the download get?',
      answer:
        'The name says the tool, the pixels and the size, such as resize-image-to-kb-600x800-48kb.jpg, so you can tell your files apart before uploading.',
    },
  ],
  sources: [],
});

export const resizeImageTo100kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 100 KB',
  title: 'Resize Image to 100 KB: Certificates and ID Proofs',
  description:
    'Get a certificate, ID card or marksheet photo under 100 KB with its text still readable. Free, private, and nothing leaves your device.',
  answer:
    'Choose the photo or scan of your document and download a JPG of at most 100 KB, then zoom into the preview to check the text.',
  intro:
    'One hundred KB leaves room for a photo of a document, such as a certificate, an ID card or a marksheet. For a document, what matters is that the smallest text can still be read. Photograph it flat in good light, crop away the table or floor around it, and let the tool find the quality that fits.',
  howTo: [
    'Photograph the document flat, from straight above, in daylight. Crop away everything around it with the crop image tool.',
    'Choose the cropped photo, or drop it on the box above.',
    `Keep “${settings.maxKb}” at 100 and leave the width and height empty, so the tool keeps as many pixels as the size allows.`,
    'Zoom into the preview and read the smallest text. If it is clear, download the file.',
  ],
  whyFail: [
    {
      problem: 'The text in the document cannot be read after resizing.',
      fix: 'Crop the photo to the edges of the document so no pixels are spent on the background. If the text is still too small, the form may accept a PDF instead: try JPG to PDF.',
    },
    {
      problem: 'The portal rejects a document with dark corners or shadows.',
      fix: 'Take the photo again near a window or under a bright light, holding the phone flat above the page so your shadow does not fall on it.',
    },
    {
      problem: 'The document photo is tilted.',
      fix: 'Hold the phone flat and straight above the page. The crop image tool turns pictures only in quarter turns, so take a slanted photo again instead.',
    },
    {
      problem: 'The form wants the document as a PDF.',
      fix: 'Make the image here first, then put it into a PDF with JPG to PDF, which can also keep the PDF under a size limit.',
    },
  ],
  faqs: [
    {
      question: 'Is 100 KB enough for a document?',
      answer:
        'For one page cropped to its edges, usually yes. Check by zooming into the preview: if the smallest print can be read, the portal’s reviewer can read it too.',
    },
    {
      question: 'Should I scan or photograph the document?',
      answer:
        'Either works. A scanner gives even light; a phone photo is fine if the page is flat, well lit and fills the picture.',
    },
    {
      question: 'Can I upload both sides of an ID card as one image?',
      answer:
        'Only if the form asks for one image. Otherwise make each side its own file here. To send both sides in one file, put them into one PDF with JPG to PDF, one side on each page.',
    },
    {
      question: 'Will the document change colour?',
      answer:
        'No. The colours stay as they are in your photo. Only the quality and, if needed, the number of pixels are lowered.',
    },
    {
      question: 'Is it safe to resize an ID card here?',
      answer:
        'The image is processed by your browser on your device and is never uploaded, so the details on your card stay with you.',
    },
  ],
  sources: [],
});

export const resizeImageTo200kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 200 KB',
  title: 'Resize Image to 200 KB: Full-Page Documents',
  description:
    'Bring a full-page document photo, a scan or a sharp photo under 200 KB with the details kept. Free, private, and checked to the exact byte.',
  answer:
    'Choose your image and download a JPG of at most 200 KB, keeping as many pixels as that size allows.',
  intro:
    'Two hundred KB leaves room for a whole page of text or a detailed photo. An A4 page scanned at 150 DPI is 1240 × 1754 pixels, which is enough for normal print to be read. The tool keeps the full size when it fits at a clear quality, and lowers the number of pixels only when it does not.',
  howTo: [
    'Choose your image, or drop it on the box above. You can add several pages at once.',
    `“${settings.maxKb}” is already 200. Leave “${settings.minKb}” empty unless the form gives a smallest size.`,
    'Leave the width and height empty, or type the pixels the form asks for.',
    'Zoom into the preview to check the details, then download each file or all of them as a ZIP.',
  ],
  whyFail: [
    {
      problem: 'The page is readable on your phone but blurry on the portal.',
      fix: 'Start from the original photo, not a copy sent through a chat app, which shrinks photos. Then make it 200 KB here.',
    },
    {
      problem: 'The image was saved as PNG and is far too large.',
      fix: `Keep “${settings.format}” on JPG. A photo or scan saved as PNG can be many times larger than the same picture as JPG.`,
    },
    {
      problem: 'Several pages must go in one upload.',
      fix: 'Make each page 200 KB here if needed, then combine them with JPG to PDF, or merge existing PDFs with merge PDF.',
    },
  ],
  faqs: [
    {
      question: 'How many pixels fit in 200 KB?',
      answer:
        'It depends on the picture: a page of text on white needs far fewer bytes than a photo full of detail. The tool tries the full size first and makes the picture smaller only when the full size would not stay clear.',
    },
    {
      question: 'What is 150 DPI in pixels for an A4 page?',
      answer:
        'An A4 page is 8.27 × 11.69 inches, so at 150 DPI it is 1240 × 1754 pixels, and at 300 DPI it is 2480 × 3508 pixels.',
    },
    {
      question: 'Can I resize many pages at once?',
      answer: `Yes. Add up to ${String(TOOL_QUEUE_MAX_FILES)} images, and download them one by one or together as a ZIP file.`,
    },
    {
      question: 'Are my documents uploaded?',
      answer:
        'No. Your browser does all the work on your device, so the documents are never sent anywhere.',
    },
    {
      question: 'Can I get a JPG between 100 KB and 200 KB?',
      answer: `Yes. Type 100 in “${settings.minKb}”. The file is then kept between 1,02,400 and 2,00,000 bytes.`,
    },
  ],
  sources: [],
});

export const resizeImageTo500kb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 500 KB',
  title: 'Resize Image to 500 KB: High Quality, Smaller File',
  description:
    'Shrink a large photo or screenshot to at most 500 KB while keeping it sharp, for forms, email or websites. Free, private, and nothing is uploaded.',
  answer: 'Choose your photo and download a JPG of at most 500 KB that stays sharp on a screen.',
  intro:
    'At 500 KB a photo can stay sharp on a phone or laptop screen, so the aim on this page is to lose as little as possible. A phone photo of several MB has more pixels than most screens show, so the tool keeps a clear quality and lowers the number of pixels until the file fits. Screenshots and PNG files shrink the most, because saving them as JPG takes far less space.',
  howTo: [
    'Choose one or more images, or drop them on the box above.',
    `Keep “${settings.maxKb}” at 500, or lower it if your form allows less.`,
    'Leave the width and height empty to keep every pixel the size allows.',
    'Download the file, or all files together as a ZIP.',
  ],
  whyFail: [
    {
      problem: 'A screenshot with text looks smudged as JPG.',
      fix: `JPG suits photos. For a screenshot of text, choose PNG in “${settings.format}”: if it cannot reach 500 KB, the result says so and suggests JPG.`,
    },
    {
      problem: 'An iPhone photo will not open on the portal.',
      fix: 'iPhones can save photos as HEIC, which portals that ask for JPG refuse. The tool saves a JPG; if your browser cannot read HEIC, set the iPhone camera to “Most Compatible” and take the photo again.',
    },
    {
      problem: 'The photo is still too large for an email.',
      fix: 'Email limits apply to all attachments together. Lower the limit here so that every photo you attach adds up to less than the email allows.',
    },
  ],
  faqs: [
    {
      question: 'Will a 500 KB photo look worse than the original?',
      answer:
        'On a screen, usually not. The tool keeps a clear quality and as many pixels as fit, and at this size the changes are hard to see.',
    },
    {
      question: 'Why is PNG not the default?',
      answer:
        'PNG keeps every pixel exactly, which makes photos very large. JPG gives a far smaller file that looks the same to the eye.',
    },
    {
      question: 'Does it keep the date and place the photo was taken?',
      answer:
        'No. Those details are removed, so the file does not reveal where you were. Only the picture is kept.',
    },
    {
      question: 'Can I make a photo bigger than it is?',
      answer:
        'This page only makes files smaller. To raise a file to a minimum size, use increase image size in KB.',
    },
    {
      question: 'Does the tool work on a slow connection?',
      answer:
        'Yes. Only the page and the tool are downloaded; your photos are processed on your device, so their size does not affect your data use.',
    },
  ],
  sources: [],
});

export const resizeImageTo1mb: ToolContent = ({ settings }) => ({
  h1: 'Resize image to 1 MB',
  title: 'Resize Image to 1 MB: Photos Under 1 MB, Free',
  description:
    'Make large photos at most 1 MB (10,00,000 bytes) for upload limits, email and websites, one at a time or in a batch. Free and private.',
  answer:
    'Choose one or more photos and download JPGs of at most 1 MB each, with the detail kept wherever it fits.',
  intro:
    'Here 1 MB means 1000 KB, which is 10,00,000 bytes. Some systems count 1 MB as 10,48,576 bytes, so a file of 10,00,000 bytes passes either way. A phone photo usually fits 1 MB and still looks sharp on a screen, so this page is handy when an upload form caps every file at 1 MB.',
  howTo: [
    'Choose the photos, or drop them on the box above. You can add many at once.',
    `“${settings.maxKb}” is already 1000, which is 1 MB.`,
    'Leave the width and height empty to keep the pixels wherever they fit.',
    'Download each photo, or all of them together as a ZIP file.',
  ],
  whyFail: [
    {
      problem: 'The portal says the file is over 1 MB though your phone shows 1 MB.',
      fix: 'Phones round sizes, and a file shown as 1 MB can be just over the limit. Files from this page are at most 10,00,000 bytes, which passes.',
    },
    {
      problem: 'Many photos must be uploaded and each one is too large.',
      fix: `Add them all at once: up to ${String(TOOL_QUEUE_MAX_FILES)} photos get the same 1 MB limit, and the ZIP keeps their order.`,
    },
    {
      problem: 'The portal accepts only JPG.',
      fix: `Keep “${settings.format}” on JPG. Photos in PNG or WebP are saved as JPG, and so are HEIC photos where your browser can open them.`,
    },
  ],
  faqs: [
    {
      question: 'Is 1 MB 1000 KB or 1024 KB?',
      answer:
        'Both are used. This page takes the stricter one, 1000 KB of 1000 bytes, which is 10,00,000 bytes, so the file passes either reading.',
    },
    {
      question: 'Will my photos lose quality?',
      answer:
        'Very little that a screen shows. A phone photo has more pixels than most screens can show, so the tool keeps a clear JPG quality and lowers the number of pixels until the photo fits 1 MB.',
    },
    {
      question: 'Can I get all the photos in one download?',
      answer: 'Yes. Once they are ready, download them together as a ZIP file, or one by one.',
    },
    {
      question: 'Are the photos uploaded to a server?',
      answer:
        'No. Every photo is processed on your device, which is also why many photos at once work on a slow connection.',
    },
    {
      question: 'What if a photo is already under 1 MB?',
      answer:
        'It is saved again as a clean JPG, turned the right way up and without location details, and still at most 1 MB.',
    },
  ],
  sources: [],
});
