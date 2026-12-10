/**
 * First check on every file a tool receives (AGENTS.md §7): empty files, size limits and the real
 * type from the magic bytes. File names are never looked at.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { megabytesDown, megabytesUp } from '@formtools/shared/units';
import { detectFileKind, KIND_LABELS, type FileKind, type ImageKind } from './detect';

/** FILE_TOO_LARGE for `size` bytes against a limit of `maxBytes`. */
export function tooLarge(size: number, maxBytes: number): AppError {
  return new AppError('FILE_TOO_LARGE', {
    sizeMb: megabytesUp(size),
    maxMb: megabytesDown(maxBytes),
  });
}

/** FILES_TOO_LARGE for files of `total` bytes together against a limit of `maxBytes`. */
export function filesTooLarge(total: number, maxBytes: number): AppError {
  return new AppError('FILES_TOO_LARGE', {
    sizeMb: megabytesUp(total),
    maxMb: megabytesDown(maxBytes),
  });
}

/** The error for the file at `index` of several, numbered from 1 as the list on screen shows it. */
export function forFile(error: AppError, index: number): AppError {
  return new AppError(error.code, { ...error.details, fileNumber: index + 1 });
}

function checkSize(bytes: Uint8Array, maxBytes: number): AppError | null {
  if (bytes.length === 0) return new AppError('FILE_EMPTY');
  return bytes.length > maxBytes ? tooLarge(bytes.length, maxBytes) : null;
}

/** FILE_TYPE_UNSUPPORTED naming the formats to use instead. */
export function unsupportedType(accepted: readonly FileKind[]): AppError {
  return new AppError('FILE_TYPE_UNSUPPORTED', {
    accepted: accepted.map((kind) => KIND_LABELS[kind]).join(', '),
  });
}

/**
 * The file's format when it is one of `accepted`, the formats of the tool; otherwise the error
 * names those formats, so that the user knows what to upload instead.
 */
export function checkImageInput<K extends ImageKind>(
  bytes: Uint8Array,
  maxBytes: number,
  accepted: readonly K[],
): Result<K, AppError> {
  const sizeError = checkSize(bytes, maxBytes);
  if (sizeError !== null) return err(sizeError);
  const kind = detectFileKind(bytes);
  const found = accepted.find((item) => item === kind);
  return found === undefined ? err(unsupportedType(accepted)) : ok(found);
}

export function checkPdfInput(bytes: Uint8Array, maxBytes: number): Result<'pdf', AppError> {
  const sizeError = checkSize(bytes, maxBytes);
  if (sizeError !== null) return err(sizeError);
  return detectFileKind(bytes) === 'pdf' ? ok('pdf') : err(unsupportedType(['pdf']));
}
