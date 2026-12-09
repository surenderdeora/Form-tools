import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FONT_FILES } from '@formtools/shared/fonts';
import {
  ENGINE_ASSET_PATHS,
  ENGINE_ASSETS_PATH,
  engineAssetCopies,
  isServedPdfjsFile,
  PDFJS_FOLDERS,
} from './engine-assets';
import { absoluteEngineAssets } from './tool/engine-urls';

const require = createRequire(import.meta.url);

function packageDir(packageName: string): string {
  return dirname(require.resolve(`${packageName}/package.json`));
}

function installedVersion(packageName: string): string {
  const manifest: unknown = require(`${packageName}/package.json`);
  if (typeof manifest !== 'object' || manifest === null || !('version' in manifest)) {
    throw new Error(`${packageName} has no version`);
  }
  return String(manifest.version);
}

const copies = engineAssetCopies((packageName, folder) =>
  readdirSync(join(packageDir(packageName), folder)),
);

describe('engine assets (ADR-0064)', () => {
  it('copy every pdf.js data file the engine may fetch, and only files that exist', () => {
    for (const folder of Object.values(PDFJS_FOLDERS)) {
      const files = readdirSync(join(packageDir('pdfjs-dist'), folder)).filter(isServedPdfjsFile);
      expect(files.length, folder).toBeGreaterThan(0);
      for (const file of files) {
        expect(copies.some((copy) => copy.source === `${folder}/${file}`)).toBe(true);
      }
    }
    expect(copies.some((copy) => copy.source === 'wasm/openjpeg.wasm')).toBe(true);
    for (const copy of copies) {
      expect(existsSync(join(packageDir(copy.packageName), copy.source)), copy.source).toBe(true);
    }
  });

  it('never serve QuickJS or the standard fonts', () => {
    expect(isServedPdfjsFile('quickjs-eval.wasm')).toBe(false);
    expect(isServedPdfjsFile('LICENSE_PDFJS_QUICKJS')).toBe(false);
    for (const copy of copies) {
      expect(copy.source).not.toMatch(/quickjs|standard_fonts/iu);
    }
  });

  it('put every file under a folder named after the exact package version', () => {
    for (const copy of copies) {
      expect(copy.target).toMatch(
        new RegExp(
          `^${ENGINE_ASSETS_PATH.slice(1)}/${copy.packageName}@${installedVersion(copy.packageName)}/`,
        ),
      );
    }
    expect(new Set(copies.map((copy) => copy.target)).size).toBe(copies.length);
  });

  it('point the engine at the copied files', () => {
    const served = new Set(copies.map((copy) => `/${copy.target}`));
    for (const folder of Object.values(ENGINE_ASSET_PATHS.pdfjs)) {
      expect(folder.endsWith('/')).toBe(true);
      expect([...served].some((path) => path.startsWith(folder))).toBe(true);
    }
    expect(ENGINE_ASSET_PATHS.fonts.map((font) => served.has(font.url))).toEqual([true, true]);
    expect(ENGINE_ASSET_PATHS.fonts.map((font) => font.unicodeRange)).toEqual([
      FONT_FILES.latin.unicodeRange,
      FONT_FILES.devanagari.unicodeRange,
    ]);
  });

  it('reach a worker as absolute URLs on the page origin, whatever page asks', () => {
    for (const page of ['https://example.org/hi/compress-pdf', 'https://example.org/']) {
      const assets = absoluteEngineAssets(ENGINE_ASSET_PATHS, page);
      expect(assets.pdfjs).toEqual({
        cMapUrl: `https://example.org${ENGINE_ASSET_PATHS.pdfjs.cMapUrl}`,
        wasmUrl: `https://example.org${ENGINE_ASSET_PATHS.pdfjs.wasmUrl}`,
        iccUrl: `https://example.org${ENGINE_ASSET_PATHS.pdfjs.iccUrl}`,
      });
      expect(assets.fonts).toEqual(
        ENGINE_ASSET_PATHS.fonts.map((font) => ({
          ...font,
          url: `https://example.org${font.url}`,
        })),
      );
    }
  });
});
