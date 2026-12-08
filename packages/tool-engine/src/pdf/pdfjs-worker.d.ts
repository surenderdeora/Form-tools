/**
 * pdf.js publishes its worker module without typings, so package.json maps `#pdfjs-worker` to the
 * module and its types to this file, which reaches every program that compiles the engine. The
 * engine only hands the module to pdf.js (as `globalThis.pdfjsWorker`), so its one export is
 * declared and nothing else.
 */
export declare const WorkerMessageHandler: unknown;
