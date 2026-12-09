import type { ToolContentTable } from '../types';
import { resizeImageToKb } from './resize-image-to-kb';

/** Hindi copy of the tool and size preset pages, by page slug. */
export const HI_TOOL_CONTENT: ToolContentTable = new Map([['resize-image-to-kb', resizeImageToKb]]);
