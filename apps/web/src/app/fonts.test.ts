import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FONT_FILES, fontFilePath } from '@formtools/shared/fonts';

/** next/font reads its options at build time, so fonts.ts holds literals; they must match. */
describe('self-hosted fonts', () => {
  const source = readFileSync(new URL('./fonts.ts', import.meta.url), 'utf8');

  it.each(Object.entries(FONT_FILES))('serves the shared %s file, weights and range', (_, font) => {
    expect(source).toContain(`src: '../../${fontFilePath(font)}'`);
    expect(source).toContain(`weight: '${font.weight}'`);
    expect(source).toContain(`'${font.unicodeRange}'`);
  });
});
