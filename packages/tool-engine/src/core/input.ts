/**
 * First check on every file a tool receives (AGENTS.md §7): empty files, size limits and the real
 * type from the magic bytes. File names are never looked at.
 */
import { MIB } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { detectFileKind, IMAGE_KINDS, KIND_LABELS, type FileKind, type ImageKind } from './detect';

function checkSize(bytes: Uint8Array, maxBytes: number): AppError | null {
  if (bytes.length === 0) return new AppError('FILE_EMPTY');
  if (bytes.length > maxBytes) {
    return new AppError('FILE_TOO_LARGE', {
      // Rounded up so that a file just over the limit never reads as equal to it.
      sizeMb: Math.ceil((bytes.length / MIB) * 10) / 10,
      maxMb: Math.floor((maxBytes / MIB) * 10) / 10,
    });
  }
  return null;
}

/** FILE_TYPE_UNSUPPORTED naming the formats to use instead. */
export function unsupportedType(accepted: readonly FileKind[]): AppError {
  return new AppError('FILE_TYPE_UNSUPPORTED', {
    accepted: accepted.map((kind) => KIND_LABELS[kind]).join(', '),
  });
}

export function checkImageInput(bytes: Uint8Array, maxBytes: number): Result<ImageKind, AppError> {
  const sizeError = checkSize(bytes, maxBytes);
  if (sizeError !== null) return err(sizeError);
  const kind = detectFileKind(bytes);
  if (kind === null || kind === 'pdf') return err(unsupportedType(IMAGE_KINDS));
  return ok(kind);
}

export function checkPdfInput(bytes: Uint8Array, maxBytes: number): Result<'pdf', AppError> {
  const sizeError = checkSize(bytes, maxBytes);
  if (sizeError !== null) return err(sizeError);
  return detectFileKind(bytes) === 'pdf' ? ok('pdf') : err(unsupportedType(['pdf']));
}
