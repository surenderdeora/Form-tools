/**
 * The engine's files as absolute URLs (ADR-0064). The server hands a workspace the site paths of
 * `ENGINE_ASSET_PATHS`; a worker resolves relative URLs against its own script, so the page makes
 * them absolute before a task starts. Kept apart from `engine-assets.ts`, which reads package
 * manifests that never need to reach the browser.
 */
import type { EngineAssetPaths } from '../engine-assets';

export type EngineFonts = EngineAssetPaths['fonts'];

/** The fonts of the text the engine draws, with absolute URLs. */
export function absoluteFonts(fonts: EngineFonts, base: string): EngineFonts {
  return fonts.map((font) => ({ ...font, url: new URL(font.url, base).href }));
}

export function absoluteEngineAssets(paths: EngineAssetPaths, base: string): EngineAssetPaths {
  const absolute = (path: string) => new URL(path, base).href;
  return {
    pdfjs: {
      cMapUrl: absolute(paths.pdfjs.cMapUrl),
      wasmUrl: absolute(paths.pdfjs.wasmUrl),
      iccUrl: absolute(paths.pdfjs.iccUrl),
    },
    fonts: absoluteFonts(paths.fonts, base),
  };
}
