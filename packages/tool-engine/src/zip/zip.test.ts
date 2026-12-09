import { unzipSync } from 'fflate';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { safeEntryName, withUniqueNames, zipFiles } from './zip';

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

function unzipped(archive: Uint8Array): [string, number[]][] {
  return Object.entries(unzipSync(archive)).map(([name, data]) => [name, [...data]]);
}

describe('ZIP of a batch', () => {
  it('stores every file as it is, in order', () => {
    const result = zipFiles([
      { name: 'photo-resizer-200x230-50kb.jpg', bytes: bytes(1, 2, 3) },
      { name: 'merged.pdf', bytes: bytes(4, 5) },
    ]);
    if (!result.ok) throw result.error;
    expect(unzipped(result.value)).toEqual([
      ['photo-resizer-200x230-50kb.jpg', [1, 2, 3]],
      ['merged.pdf', [4, 5]],
    ]);
    // Local file header: compression method 0 (stored).
    expect(result.value[8]).toBe(0);
  });

  it('numbers names that a batch repeats, ignoring case as Windows and macOS do', () => {
    const result = zipFiles([
      { name: 'a.jpg', bytes: bytes(1) },
      { name: 'a.jpg', bytes: bytes(2) },
      { name: 'A.JPG', bytes: bytes(3) },
      { name: 'a-2.jpg', bytes: bytes(4) },
      { name: 'notes', bytes: bytes(5) },
      { name: 'notes', bytes: bytes(6) },
    ]);
    if (!result.ok) throw result.error;
    expect(unzipped(result.value)).toEqual([
      ['a.jpg', [1]],
      ['a-2.jpg', [2]],
      ['A-3.JPG', [3]],
      ['a-2-2.jpg', [4]],
      ['notes', [5]],
      ['notes-2', [6]],
    ]);
  });

  it('keeps names inside the archive and readable everywhere', () => {
    expect(safeEntryName('../../etc/passwd')).toBe('-..-etc-passwd');
    expect(safeEntryName('a\\b:c*d?e"f<g>h|i\u0000j.jpg')).toBe('a-b-c-d-e-f-g-h-i-j.jpg');
    expect(safeEntryName('  ...  ')).toBe('file');
    expect(safeEntryName('.hidden')).toBe('hidden');
    expect(safeEntryName('फ़ोटो.jpg')).toBe('फ़ोटो.jpg'.normalize('NFC'));
    const result = zipFiles([{ name: 'फ़ोटो.jpg', bytes: bytes(7) }]);
    if (!result.ok) throw result.error;
    expect(Object.keys(unzipSync(result.value))).toEqual(['फ़ोटो.jpg'.normalize('NFC')]);
  });

  it('refuses an empty batch and reports an archive it cannot write', () => {
    expect(zipFiles([])).toMatchObject({ ok: false, error: { code: 'INPUT_INVALID' } });
    // A ZIP entry name has at most 65 535 bytes.
    expect(zipFiles([{ name: 'a'.repeat(70_000), bytes: bytes(1) }])).toMatchObject({
      ok: false,
      error: { code: 'ZIP_FAILED' },
    });
  });

  it('stores a file whose name is a special key of JavaScript objects', () => {
    const result = zipFiles([
      { name: '__proto__', bytes: bytes(7, 8) },
      { name: 'constructor', bytes: bytes(9) },
    ]);
    if (!result.ok) throw result.error;
    const files = new Map(Object.entries(unzipSync(result.value)));
    expect([...files.keys()]).toEqual(['__proto__-2', 'constructor']);
    expect([...(files.get('__proto__-2') ?? [])]).toEqual([7, 8]);
  });

  it('property: names stay unique without folders, and the files are unchanged', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            name: fc.oneof(fc.constantFrom('a.jpg', 'A.jpg', 'a-2.jpg', 'b', '.pdf'), fc.string()),
            bytes: fc.uint8Array({ maxLength: 16 }),
          }),
          { minLength: 1, maxLength: 12 },
        ),
        (entries) => {
          const renamed = withUniqueNames(entries);
          const lowered = renamed.map((entry) => entry.name.toLowerCase());
          const result = zipFiles(entries);
          if (!result.ok) return false;
          // By name: object keys that look like integers would come first.
          const files = new Map(Object.entries(unzipSync(result.value)));
          return (
            new Set(lowered).size === entries.length &&
            renamed.every((entry) => entry.name !== '' && !/[/\\]/u.test(entry.name)) &&
            files.size === entries.length &&
            renamed.every(
              (entry, index) => files.get(entry.name)?.join() === entries[index]?.bytes.join(),
            )
          );
        },
      ),
    );
  });
});
