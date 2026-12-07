/** pdf.js's data folders for browser tests, served by the Vitest server from this package's dependencies. */
import type { PdfjsAssets } from '../pdf/pdfjs';
import { PACKAGE_ROOT } from './fixtures';

const PDFJS_ROOT = new URL('node_modules/pdfjs-dist/', PACKAGE_ROOT).href;

export const PDFJS_ASSETS: PdfjsAssets = {
  cMapUrl: new URL('cmaps/', PDFJS_ROOT).href,
  wasmUrl: new URL('wasm/', PDFJS_ROOT).href,
  iccUrl: new URL('iccs/', PDFJS_ROOT).href,
};
