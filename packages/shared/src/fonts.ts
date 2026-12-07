/**
 * The self-hosted font files (Fontsource variable builds, SIL OFL 1.1, ADR-0039): Inter for Latin
 * text and Noto Sans Devanagari for Hindi. The web app serves them through next/font, which needs
 * literals in apps/web/src/app/fonts.ts (a test there keeps them equal to these). The tool engine
 * draws text on canvases with the same files and ranges (the name and date strip).
 */

export interface FontFile {
  /** npm package that ships the file. */
  readonly packageName: string;
  /** File name inside the package's `files/` folder. */
  readonly file: string;
  /** CSS font-weight range of the variable font. */
  readonly weight: string;
  /** CSS unicode-range of the subset in the file. */
  readonly unicodeRange: string;
}

export const FONT_FILES = {
  latin: {
    packageName: '@fontsource-variable/inter',
    file: 'inter-latin-wght-normal.woff2',
    weight: '100 900',
    unicodeRange:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  devanagari: {
    packageName: '@fontsource-variable/noto-sans-devanagari',
    file: 'noto-sans-devanagari-devanagari-wght-normal.woff2',
    weight: '100 900',
    unicodeRange:
      'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF,U+11B00-11B09',
  },
} as const satisfies Record<string, FontFile>;

/** Path of a font file relative to a package folder (where pnpm links its dependencies). */
export function fontFilePath(font: FontFile): string {
  return `node_modules/${font.packageName}/files/${font.file}`;
}
