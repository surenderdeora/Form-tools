/**
 * The error for a size limit that no setting reaches (AGENTS.md §7). It names the limit and the
 * smallest size reached, both in the 1000-byte KB that limits are set in.
 */
import { AppError } from '@formtools/shared/errors';
import { KB_MAX_FACTOR } from '@formtools/shared/units';

export function targetUnreachable(
  code: 'TARGET_SIZE_UNREACHABLE' | 'PDF_TARGET_UNREACHABLE',
  maxBytes: number,
  smallestBytes: number,
): AppError {
  return new AppError(code, {
    targetKb: maxBytes / KB_MAX_FACTOR,
    // Rounded up so that a size just over the limit never reads as equal to it.
    smallestKb: Math.ceil((smallestBytes / KB_MAX_FACTOR) * 10) / 10,
  });
}
