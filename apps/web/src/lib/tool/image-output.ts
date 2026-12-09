/**
 * Results of the image tools (AGENTS.md §6–7): the file to download, named after the tool and
 * its size, and what the engine read back from its bytes, as the workspace shows them.
 */
import { CANVAS_LIMITS } from '@formtools/shared/constants';
import { KIND_LABELS, type ImageKind } from '@formtools/tool-engine/core/detect';
import type { ImageNotice, ImageResult } from '@formtools/tool-engine/image/pipeline';
import type { ImageCheck } from '@formtools/tool-engine/image/verdict';
import { blobOf, imageFileName } from './files';
import type { WorkspaceText } from './text';
import { verdictParts } from './verdict';
import { sizeFacts, type ItemView } from './view';

export interface ImageOutput {
  readonly blob: Blob;
  readonly name: string;
  readonly kind: ImageKind;
  readonly bytes: number;
  readonly width: number;
  readonly height: number;
  /** Dots per inch written in the file, when it states the same for both directions. */
  readonly dpi: number | null;
  readonly checks: readonly ImageCheck[];
  readonly notices: readonly ImageNotice[];
}

/** The engine's result as a Blob (its bytes are not kept twice) and the facts read from it. */
export function toImageOutput(result: ImageResult, tool: string): ImageOutput {
  const { info, checks } = result.verdict;
  const { density } = info;
  return {
    blob: blobOf(result.bytes, result.mime),
    name: imageFileName(tool, {
      width: info.width,
      height: info.height,
      bytes: info.bytes,
      format: result.format,
    }),
    kind: info.kind,
    bytes: info.bytes,
    width: info.width,
    height: info.height,
    dpi: density !== null && density.x === density.y ? density.x : null,
    checks,
    notices: result.notices,
  };
}

export function imageBlobs(output: ImageOutput): readonly Blob[] {
  return [output.blob];
}

function noticeText(text: WorkspaceText, notice: ImageNotice, output: ImageOutput): string {
  const message = text.messages.notices.image[notice];
  const size = { width: text.number(output.width), height: text.number(output.height) };
  switch (notice) {
    case 'resized':
      return text.format(message, size);
    case 'reduced':
      return text.format(message, { ...size, max: text.number(CANVAS_LIMITS.workingMaxSide) });
    case 'webp-fallback':
    case 'upscaled':
    case 'padded':
      return message;
  }
}

export function imageView(output: ImageOutput, text: WorkspaceText): ItemView {
  const { result } = text.messages;
  const facts = [
    ...sizeFacts(text, output.bytes),
    text.format(result.pixels, {
      width: text.number(output.width),
      height: text.number(output.height),
    }),
  ];
  if (output.dpi !== null) facts.push(text.format(result.dpi, { dpi: text.number(output.dpi) }));
  facts.push(KIND_LABELS[output.kind]);
  return {
    files: [{ blob: output.blob, name: output.name }],
    preview: output.blob,
    facts,
    verdict: verdictParts(output.checks),
    notices: output.notices.map((notice) => noticeText(text, notice, output)),
  };
}
