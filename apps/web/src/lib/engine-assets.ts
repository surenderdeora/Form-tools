/**
 * Files the tool engine fetches while it works (ADR-0064): pdf.js's CMaps, image decoders and
 * ICC profiles (ADR-0059) and the fonts of the name and date strip. `scripts/engine-assets.ts`
 * copies them into `public/` under folders named after the exact package versions, so a URL
 * changes whenever its content can, and every file is cached for a year.
 */
import interPackage from '@fontsource-variable/inter/package.json';
import devanagariPackage from '@fontsource-variable/noto-sans-devanagari/package.json';
import pdfjsPackage from 'pdfjs-dist/package.json';
import { FONT_FILES, type FontFile } from '@formtools/shared/fonts';

/** Site path of the copied files (also excluded from the proxy's matcher). */
export const ENGINE_ASSETS_PATH = '/engine';

/** Cache policy of the copied files: their folder names change with their content. */
export const ENGINE_ASSETS_CACHE_CONTROL = 'public, max-age=31536000, immutable';

const PDFJS_PACKAGE = 'pdfjs-dist';

/**
 * The pdf.js folders the site serves, by the engine option that points at them. `standard_fonts`
 * is never served (parts of it are GPL-licensed, ADR-0059).
 */
export const PDFJS_FOLDERS = { cMapUrl: 'cmaps', wasmUrl: 'wasm', iccUrl: 'iccs' } as const;
type PdfjsOption = keyof typeof PDFJS_FOLDERS;

/** QuickJS runs a document's own JavaScript, which the engine never does, so it is not served. */
export function isServedPdfjsFile(name: string): boolean {
  return !/quickjs/iu.test(name);
}

const TEXT_FONTS: readonly FontFile[] = [FONT_FILES.latin, FONT_FILES.devanagari];

const VERSIONS: ReadonlyMap<string, string> = new Map([
  [PDFJS_PACKAGE, pdfjsPackage.version],
  [FONT_FILES.latin.packageName, interPackage.version],
  [FONT_FILES.devanagari.packageName, devanagariPackage.version],
]);

function packageFolder(packageName: string): string {
  const version = VERSIONS.get(packageName);
  if (version === undefined) throw new Error(`No version known for ${packageName}`);
  return `${ENGINE_ASSETS_PATH}/${packageName}@${version}`;
}

export interface EngineAssetPaths {
  /** Folders of pdf.js data, each ending in "/" (the engine's `PdfjsAssets`). */
  readonly pdfjs: Readonly<Record<PdfjsOption, string>>;
  /** Fonts of the text the engine draws (the engine's `FontSource`). */
  readonly fonts: readonly {
    readonly url: string;
    readonly unicodeRange: string;
    readonly weight: string;
  }[];
}

/** Site paths of the engine's files; the page makes them absolute before they reach a worker. */
export const ENGINE_ASSET_PATHS: EngineAssetPaths = {
  pdfjs: {
    cMapUrl: `${packageFolder(PDFJS_PACKAGE)}/${PDFJS_FOLDERS.cMapUrl}/`,
    wasmUrl: `${packageFolder(PDFJS_PACKAGE)}/${PDFJS_FOLDERS.wasmUrl}/`,
    iccUrl: `${packageFolder(PDFJS_PACKAGE)}/${PDFJS_FOLDERS.iccUrl}/`,
  },
  fonts: TEXT_FONTS.map((font) => ({
    url: `${packageFolder(font.packageName)}/${font.file}`,
    unicodeRange: font.unicodeRange,
    weight: font.weight,
  })),
};

export interface AssetCopy {
  readonly packageName: string;
  /** Path inside the package. */
  readonly source: string;
  /** Path inside `public/`. */
  readonly target: string;
}

/**
 * Every file to copy. `listFolder` names the files in a folder of an installed package, so the
 * copy follows the package's own contents.
 */
export function engineAssetCopies(
  listFolder: (packageName: string, folder: string) => readonly string[],
): AssetCopy[] {
  const copies: AssetCopy[] = [];
  for (const folder of Object.values(PDFJS_FOLDERS)) {
    for (const name of listFolder(PDFJS_PACKAGE, folder).filter(isServedPdfjsFile)) {
      copies.push({
        packageName: PDFJS_PACKAGE,
        source: `${folder}/${name}`,
        target: `${packageFolder(PDFJS_PACKAGE)}/${folder}/${name}`.slice(1),
      });
    }
  }
  for (const font of TEXT_FONTS) {
    copies.push({
      packageName: font.packageName,
      source: `files/${font.file}`,
      target: `${packageFolder(font.packageName)}/${font.file}`.slice(1),
    });
  }
  return copies;
}
