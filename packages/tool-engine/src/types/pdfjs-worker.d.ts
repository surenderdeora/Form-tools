/**
 * pdf.js publishes its worker module without typings. The engine only hands the module to pdf.js
 * (as `globalThis.pdfjsWorker`), so its one export is declared and nothing else.
 */
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown;
}
