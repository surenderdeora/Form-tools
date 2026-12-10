import type { ToolContentTable } from '../types';
import { addNameDateOnPhoto } from './add-name-date-on-photo';
import { ageCalculator } from './age-calculator';
import { cgpaToPercentage } from './cgpa-to-percentage';
import { changeImageDpi } from './change-image-dpi';
import { compressPdf } from './compress-pdf';
import { cropImage } from './crop-image';
import { imageCompressor } from './image-compressor';
import { imageConverter } from './image-converter';
import { imageSizeChecker } from './image-size-checker';
import { increaseImageSizeKb } from './increase-image-size-kb';
import { jpgToPdf } from './jpg-to-pdf';
import { mergePdf } from './merge-pdf';
import { pdfToJpg } from './pdf-to-jpg';
import { photoResizer } from './photo-resizer';
import { resizeImageToKb } from './resize-image-to-kb';
import { signatureResizer } from './signature-resizer';
import { splitPdf } from './split-pdf';

/** English copy of the tool and size preset pages, by page slug. */
export const EN_TOOL_CONTENT: ToolContentTable = new Map([
  ['resize-image-to-kb', resizeImageToKb],
  ['photo-resizer', photoResizer],
  ['image-compressor', imageCompressor],
  ['increase-image-size-kb', increaseImageSizeKb],
  ['signature-resizer', signatureResizer],
  ['image-converter', imageConverter],
  ['change-image-dpi', changeImageDpi],
  ['image-size-checker', imageSizeChecker],
  ['add-name-date-on-photo', addNameDateOnPhoto],
  ['crop-image', cropImage],
  ['compress-pdf', compressPdf],
  ['jpg-to-pdf', jpgToPdf],
  ['pdf-to-jpg', pdfToJpg],
  ['merge-pdf', mergePdf],
  ['split-pdf', splitPdf],
  ['age-calculator', ageCalculator],
  ['cgpa-to-percentage', cgpaToPercentage],
]);
