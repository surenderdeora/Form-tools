import type { ToolContentTable } from '../types';
import { addNameDateOnPhoto } from './add-name-date-on-photo';
import { ageCalculator } from './age-calculator';
import { cgpaToPercentage } from './cgpa-to-percentage';
import { changeImageDpi } from './change-image-dpi';
import { compressPdf } from './compress-pdf';
import { cropImage } from './crop-image';
import { imageCompressor } from './image-compressor';
import { imageConverter } from './image-converter';
import {
  resizeImageTo10kb,
  resizeImageTo100kb,
  resizeImageTo1mb,
  resizeImageTo200kb,
  resizeImageTo20kb,
  resizeImageTo30kb,
  resizeImageTo500kb,
  resizeImageTo50kb,
} from './image-kb-presets';
import {
  resizeImageTo140x60Pixels,
  resizeImageTo200x230Pixels,
  resizeImageTo600x600Pixels,
} from './image-pixel-presets';
import { imageSizeChecker } from './image-size-checker';
import { increaseImageSizeKb } from './increase-image-size-kb';
import { jpgToPdf } from './jpg-to-pdf';
import { mergePdf } from './merge-pdf';
import {
  compressPdfTo100kb,
  compressPdfTo1mb,
  compressPdfTo200kb,
  compressPdfTo500kb,
} from './pdf-kb-presets';
import { passportPhotoMaker } from './passport-photo-maker';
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
  ['passport-photo-maker', passportPhotoMaker],
  ['compress-pdf', compressPdf],
  ['jpg-to-pdf', jpgToPdf],
  ['pdf-to-jpg', pdfToJpg],
  ['merge-pdf', mergePdf],
  ['split-pdf', splitPdf],
  ['age-calculator', ageCalculator],
  ['cgpa-to-percentage', cgpaToPercentage],
  ['resize-image-to-10kb', resizeImageTo10kb],
  ['resize-image-to-20kb', resizeImageTo20kb],
  ['resize-image-to-30kb', resizeImageTo30kb],
  ['resize-image-to-50kb', resizeImageTo50kb],
  ['resize-image-to-100kb', resizeImageTo100kb],
  ['resize-image-to-200kb', resizeImageTo200kb],
  ['resize-image-to-500kb', resizeImageTo500kb],
  ['resize-image-to-1mb', resizeImageTo1mb],
  ['compress-pdf-to-100kb', compressPdfTo100kb],
  ['compress-pdf-to-200kb', compressPdfTo200kb],
  ['compress-pdf-to-500kb', compressPdfTo500kb],
  ['compress-pdf-to-1mb', compressPdfTo1mb],
  ['resize-image-to-200x230-pixels', resizeImageTo200x230Pixels],
  ['resize-image-to-140x60-pixels', resizeImageTo140x60Pixels],
  ['resize-image-to-600x600-pixels', resizeImageTo600x600Pixels],
]);
