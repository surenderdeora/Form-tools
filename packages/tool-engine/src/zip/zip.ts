/**
 * "Download all (ZIP)" (AGENTS.md §6): the finished files of a batch in one archive. Images and
 * PDFs are compressed already, so the entries are stored as they are: compressing them again
 * would cost seconds on a phone and save almost nothing.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { zipSync, type Zippable } from 'fflate';

export interface ZipEntry {
  /** Name in the archive. The page names files after the tool and settings, never after uploads. */
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** A name without folders or characters some systems refuse; `file` when nothing is left. */
export function safeEntryName(name: string): string {
  const cleaned = name
    .normalize('NFC')
    .replace(/[\p{Cc}<>:"/\\|?*]/gu, '-')
    .trim()
    .replace(/^\.+/u, '');
  return cleaned === '' ? 'file' : cleaned;
}

/** The name with `-2`, `-3`, … before its extension. */
function numbered(name: string, count: number): string {
  const dot = name.lastIndexOf('.');
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  return `${stem}-${String(count)}${extension}`;
}

/**
 * Names fflate cannot store: it keys entries by name in plain objects, where `__proto__` sets the
 * object's prototype instead of adding an entry. They are numbered like a repeated name.
 */
const RESERVED_NAMES: readonly string[] = ['__proto__'];

/**
 * The entries with safe names, each used once. A batch made with the same settings produces
 * equal names, and an archive holding two entries of one name loses one of them when extracted
 * (Windows and macOS also treat names that differ only in case as the same file).
 */
export function withUniqueNames(entries: readonly ZipEntry[]): ZipEntry[] {
  const taken = new Set<string>(RESERVED_NAMES);
  return entries.map((entry) => {
    const safe = safeEntryName(entry.name);
    let name = safe;
    for (let count = 2; taken.has(name.toLowerCase()); count += 1) name = numbered(safe, count);
    taken.add(name.toLowerCase());
    return { name, bytes: entry.bytes };
  });
}

/** One archive of the entries in the order given; INPUT_INVALID without entries. */
export function zipFiles(entries: readonly ZipEntry[]): Result<Uint8Array, AppError> {
  if (entries.length === 0) return err(new AppError('INPUT_INVALID'));
  const files: Zippable = {};
  for (const entry of withUniqueNames(entries)) files[entry.name] = [entry.bytes, { level: 0 }];
  try {
    return ok(zipSync(files));
  } catch (cause) {
    return err(new AppError('ZIP_FAILED', undefined, { cause }));
  }
}
