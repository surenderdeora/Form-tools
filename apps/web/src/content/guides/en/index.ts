import type { GuideTable } from '../types';
import { kbPixelsAndDpi } from './kb-pixels-and-dpi';
import { passportSizePhotoAtHome } from './passport-size-photo-at-home';
import { reducePdfSizeForUpload } from './reduce-pdf-size-for-upload';
import { scanSignatureWithPhone } from './scan-signature-with-phone';
import { whyFormUploadsGetRejected } from './why-form-uploads-get-rejected';

/** English copy of the guides, by guide slug. */
export const EN_GUIDES: GuideTable = {
  'why-form-uploads-get-rejected': whyFormUploadsGetRejected,
  'kb-pixels-and-dpi': kbPixelsAndDpi,
  'scan-signature-with-phone': scanSignatureWithPhone,
  'passport-size-photo-at-home': passportSizePhotoAtHome,
  'reduce-pdf-size-for-upload': reducePdfSizeForUpload,
};
