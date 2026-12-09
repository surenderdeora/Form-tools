import type { ToolContentTable } from '../types';
import { resizeImageToKb } from './resize-image-to-kb';

/** English copy of the tool and size preset pages, by page slug. */
export const EN_TOOL_CONTENT: ToolContentTable = new Map([['resize-image-to-kb', resizeImageToKb]]);
