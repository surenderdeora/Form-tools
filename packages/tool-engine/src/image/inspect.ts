/**
 * What an image file is, read from its bytes without decoding: format, pixel size (as displayed,
 * after the Exif orientation), density and alpha. Powers the image size checker and the
 * machine-checked verdict on every result (AGENTS.md §7).
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import {
  detectFileKind,
  IMAGE_KINDS,
  KIND_LABELS,
  MIME_TYPES,
  type ImageKind,
} from '../core/detect';
import { readBmpInfo, readGifInfo, readHeifInfo, readWebpInfo } from './headers';
import { readJpegInfo, type Density } from './jpeg';
import { orientedSize, type Orientation } from './orientation';
import { readPngInfo } from './png';

export type ColorModel = 'grayscale' | 'color' | 'cmyk' | 'palette';

export interface ImageInfo {
  readonly kind: ImageKind;
  readonly mime: string;
  readonly bytes: number;
  /** Size as displayed: Exif orientations 5–8 swap the stored width and height. */
  readonly width: number;
  readonly height: number;
  readonly orientation: Orientation;
  readonly density: Density | null;
  /** null when the header does not say (HEIC, AVIF, GIF). */
  readonly hasAlpha: boolean | null;
  readonly colorModel: ColorModel | null;
  readonly progressive: boolean;
  readonly animated: boolean;
  /** Exif, text chunks or other non-image data present. */
  readonly hasMetadata: boolean;
}

export function inspectImage(bytes: Uint8Array): Result<ImageInfo, AppError> {
  const kind = detectFileKind(bytes);
  if (kind === null || kind === 'pdf') {
    return err(
      new AppError('FILE_TYPE_UNSUPPORTED', {
        accepted: IMAGE_KINDS.map((imageKind) => KIND_LABELS[imageKind]).join(', '),
      }),
    );
  }
  const info = readInfo(kind, bytes);
  return info === null ? err(new AppError('FILE_CORRUPT')) : ok(info);
}

function readInfo(kind: ImageKind, bytes: Uint8Array): ImageInfo | null {
  const base = { kind, mime: MIME_TYPES[kind], bytes: bytes.length };
  switch (kind) {
    case 'jpeg': {
      const jpeg = readJpegInfo(bytes);
      if (jpeg === null) return null;
      return {
        ...base,
        ...orientedSize(jpeg, jpeg.orientation),
        orientation: jpeg.orientation,
        density: jpeg.density,
        hasAlpha: false,
        colorModel: jpeg.components === 1 ? 'grayscale' : jpeg.components === 4 ? 'cmyk' : 'color',
        progressive: jpeg.progressive,
        animated: false,
        hasMetadata: jpeg.hasMetadata,
      };
    }
    case 'png': {
      const png = readPngInfo(bytes);
      if (png === null) return null;
      return {
        ...base,
        width: png.width,
        height: png.height,
        orientation: 1,
        density: png.density,
        hasAlpha: png.hasAlpha,
        colorModel:
          png.colorType === 3
            ? 'palette'
            : png.colorType === 0 || png.colorType === 4
              ? 'grayscale'
              : 'color',
        progressive: png.interlaced,
        animated: png.animated,
        hasMetadata: png.hasMetadata,
      };
    }
    case 'webp':
    case 'gif':
    case 'bmp':
    case 'heic':
    case 'avif': {
      const header = HEADER_READERS[kind](bytes);
      if (header === null) return null;
      return {
        ...base,
        width: header.width,
        height: header.height,
        orientation: 1,
        density: header.density,
        hasAlpha: header.hasAlpha,
        colorModel: null,
        progressive: false,
        animated: header.animated,
        hasMetadata: false,
      };
    }
  }
}

const HEADER_READERS = {
  webp: readWebpInfo,
  gif: readGifInfo,
  bmp: readBmpInfo,
  heic: readHeifInfo,
  avif: readHeifInfo,
} as const;
