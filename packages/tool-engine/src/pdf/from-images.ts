/**
 * JPG to PDF (AGENTS.md §7): one image per page, in the order given, on A4 or Letter (turned to
 * match each image) or on pages the size of the images, inside margins. JPEGs go in as they are
 * with their metadata removed, so no quality is lost, and the page applies their orientation.
 * Other images, and CMYK or unusual JPEGs, are decoded by the browser and stored as JPEGs on
 * white (ADR-0061). With a size limit, a file that does not fit is rebuilt from the images at the
 * finest resolution and quality that fit (ADR-0060).
 */
import { FILE_LIMIT_DEFAULTS, PDF_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { PDF_PAGE_SIZES, type PdfPageSize } from '@formtools/shared/tools';
import { isValidByteRange, type ByteRange } from '@formtools/shared/units';
import {
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
} from 'pdf-lib';
import { IMAGE_KINDS } from '../core/detect';
import { checkImageInput, filesTooLarge, forFile } from '../core/input';
import { targetUnreachable } from '../core/target';
import { paperBehind, releaseCanvas } from '../image/canvas';
import { decodeImage, drawUpright } from '../image/decode';
import { encodeLossy } from '../image/encode';
import { readJpegInfo, stripJpegMetadata } from '../image/jpeg';
import { orientedSize, pdfMatrix, type Orientation } from '../image/orientation';
import {
  layoutPage,
  mmToPoints,
  naturalSize,
  pixelSize,
  POINTS_PER_INCH,
  type PageLayout,
} from './geometry';
import { createPdf, pdfMaxBytes, savePdf, type PdfTaskOptions } from './open';
import {
  encodeMaster,
  finishSized,
  MASTER_DPI,
  MASTER_QUALITY,
  MAX_BUILDS,
  progressTo,
  searchPictures,
  type Picture,
  type Progress,
  type SizedPdf,
} from './raster';

export interface ImagesToPdfJob {
  readonly pageSize: PdfPageSize;
  readonly marginMm: number;
  /** The size limit, or null for none. */
  readonly range: ByteRange | null;
}

export interface ImagesToPdfOptions extends PdfTaskOptions {
  /** Limit for each image; `maxBytes` limits the images together. */
  readonly imageMaxBytes?: number;
}

/** An image as it goes into the PDF, and where. */
interface Placed {
  /** The file as given, decoded again for pictures when there is a size limit. */
  readonly source: Uint8Array;
  readonly layout: PageLayout;
  readonly jpeg: Uint8Array;
  /** Applied by the page for JPEGs kept as they are; 1 for images the browser decoded upright. */
  readonly orientation: Orientation;
}

function isValidJob(job: ImagesToPdfJob): boolean {
  return (
    PDF_PAGE_SIZES.includes(job.pageSize) &&
    Number.isFinite(job.marginMm) &&
    job.marginMm >= 0 &&
    job.marginMm <= PDF_LIMITS.maxMarginMm &&
    (job.range === null || isValidByteRange(job.range))
  );
}

/**
 * A JPEG that a PDF can hold as it is: 8-bit greyscale or colour with Huffman-coded DCT. CMYK is
 * left to the browser, because PDF readers disagree on whether its values are inverted.
 */
function directJpeg(
  bytes: Uint8Array,
  pageSize: PdfPageSize,
  margin: number,
): Omit<Placed, 'source'> | null {
  const info = readJpegInfo(bytes);
  if (info?.precision !== 8 || !info.huffmanDct) return null;
  if (info.components !== 1 && info.components !== 3) return null;
  const jpeg = stripJpegMetadata(bytes);
  if (jpeg === null) return null;
  const natural = naturalSize(orientedSize(info, info.orientation), info.density);
  return { layout: layoutPage(natural, pageSize, margin), jpeg, orientation: info.orientation };
}

async function placeImage(
  bytes: Uint8Array,
  job: ImagesToPdfJob,
  imageMaxBytes: number,
): Promise<Result<Placed, AppError>> {
  const checked = checkImageInput(bytes, imageMaxBytes, IMAGE_KINDS);
  if (!checked.ok) return checked;
  const margin = mmToPoints(job.marginMm);
  const direct = checked.value === 'jpeg' ? directJpeg(bytes, job.pageSize, margin) : null;
  if (direct !== null) return ok({ source: bytes, ...direct });
  const decoded = await decodeImage(bytes, { maxBytes: imageMaxBytes });
  if (!decoded.ok) return decoded;
  const { image, original, info } = decoded.value;
  paperBehind(image);
  const jpeg = await encodeLossy(image.canvas, 'jpeg', MASTER_QUALITY);
  releaseCanvas(image.canvas);
  if (!jpeg.ok) return jpeg;
  const natural = naturalSize(original, info?.density ?? null);
  return ok({
    source: bytes,
    layout: layoutPage(natural, job.pageSize, margin),
    jpeg: jpeg.value,
    orientation: 1,
  });
}

/** The PDF with every image as it was placed. */
async function buildPlaced(placed: readonly Placed[]): Promise<Uint8Array> {
  const document = await createPdf();
  for (const { layout, jpeg, orientation } of placed) {
    const image = await document.embedJpg(jpeg);
    const page = document.addPage([layout.page.width, layout.page.height]);
    const name = page.node.newXObject('Image', image.ref);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...pdfMatrix(orientation, layout.rect)),
      drawObject(name),
      popGraphicsState(),
    );
  }
  return savePdf(document);
}

/** The image upright on white, kept as a master at its placed size (MASTER_DPI at most). */
async function pictureOf(
  { source, layout }: Placed,
  imageMaxBytes: number,
): Promise<Result<Picture, AppError>> {
  const decoded = await decodeImage(source, { maxBytes: imageMaxBytes });
  if (!decoded.ok) return decoded;
  const { image } = decoded.value;
  const placedDpi = (image.canvas.width * POINTS_PER_INCH) / layout.rect.width;
  const dpi = Math.min(MASTER_DPI, placedDpi);
  const drawn = drawUpright(image.canvas, 1, pixelSize(layout.rect, dpi));
  releaseCanvas(image.canvas);
  if (!drawn.ok) return drawn;
  paperBehind(drawn.value);
  const master = await encodeMaster(drawn.value.canvas);
  releaseCanvas(drawn.value.canvas);
  if (!master.ok) return master;
  return ok({ master: master.value, dpi, page: layout.page, rect: layout.rect });
}

/**
 * Rebuilds the file from pictures of the images at the finest level under the limit. `toBeat`
 * is the size of the file built from the images as placed, or infinite when it was not built.
 */
async function fitToRange(
  placed: readonly Placed[],
  range: ByteRange,
  toBeat: number,
  progress: Progress,
  imageMaxBytes: number,
): Promise<Result<SizedPdf, AppError>> {
  const pictures: Picture[] = [];
  for (const [index, image] of placed.entries()) {
    const picture = await pictureOf(image, imageMaxBytes);
    if (!picture.ok) return err(forFile(picture.error, index));
    pictures.push(picture.value);
    progress.step();
  }
  const searched = await searchPictures(pictures, range.maxBytes, toBeat, progress.step);
  if (!searched.ok) return searched;
  progress.end();
  const outcome = searched.value;
  if (outcome.kind === 'unreachable') {
    const smallest = Math.min(outcome.smallest, toBeat);
    return err(targetUnreachable('PDF_TARGET_UNREACHABLE', range.maxBytes, smallest));
  }
  return finishSized(outcome.bytes, range, placed.length, [], outcome.level);
}

/**
 * The images as one PDF. `maxBytes` limits the images together, since all of them are in memory
 * at once; progress counts the images, and with a size limit also the search's pictures.
 */
export async function imagesToPdf(
  files: readonly Uint8Array[],
  job: ImagesToPdfJob,
  options: ImagesToPdfOptions = {},
): Promise<Result<SizedPdf, AppError>> {
  if (files.length === 0 || files.length > PDF_LIMITS.maxFiles || !isValidJob(job)) {
    return err(new AppError('INPUT_INVALID'));
  }
  const total = files.reduce((sum, file) => sum + file.length, 0);
  const maxBytes = pdfMaxBytes(options);
  if (total > maxBytes) return err(filesTooLarge(total, maxBytes));
  const imageMaxBytes = options.imageMaxBytes ?? FILE_LIMIT_DEFAULTS.imageMaxBytes;
  const { range } = job;
  const steps = range === null ? 1 : 2 + MAX_BUILDS;
  const progress = progressTo(files.length * steps, options.onProgress);
  const placed: Placed[] = [];
  for (const [index, file] of files.entries()) {
    const image = await placeImage(file, job, imageMaxBytes);
    if (!image.ok) return err(forFile(image.error, index));
    placed.push(image.value);
    progress.step();
  }
  if (range === null) return finishSized(await buildPlaced(placed), null, files.length, [], null);
  // When the images alone pass the limit, building the file would only show the same.
  const imageBytes = placed.reduce((sum, image) => sum + image.jpeg.length, 0);
  const direct = imageBytes > range.maxBytes ? null : await buildPlaced(placed);
  if (direct !== null && direct.length <= range.maxBytes) {
    progress.end();
    return finishSized(direct, range, files.length, [], null);
  }
  const toBeat = direct?.length ?? Number.POSITIVE_INFINITY;
  return fitToRange(placed, range, toBeat, progress, imageMaxBytes);
}
