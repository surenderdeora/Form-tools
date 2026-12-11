import type { Hub } from '../routes';

export const TOOL_CATEGORIES = ['image', 'pdf', 'calculator'] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_SLUGS = [
  'resize-image-to-kb',
  'photo-resizer',
  'signature-resizer',
  'image-compressor',
  'increase-image-size-kb',
  'image-converter',
  'crop-image',
  'change-image-dpi',
  'add-name-date-on-photo',
  'passport-photo-maker',
  'image-size-checker',
  'compress-pdf',
  'jpg-to-pdf',
  'pdf-to-jpg',
  'merge-pdf',
  'split-pdf',
  'age-calculator',
  'cgpa-to-percentage',
] as const;
export type ToolSlug = (typeof TOOL_SLUGS)[number];

export const IMAGE_OUTPUT_FORMATS = ['jpeg', 'png', 'webp'] as const;
export type ImageOutputFormat = (typeof IMAGE_OUTPUT_FORMATS)[number];

/** How the name and date strip prints the date (AGENTS.md §7). */
export const STRIP_DATE_FORMATS = ['DD/MM/YYYY', 'DD-MM-YYYY', 'DD.MM.YYYY'] as const;
export type StripDateFormat = (typeof STRIP_DATE_FORMATS)[number];

/**
 * Shapes of the crop box as width x height: free, square, portrait and landscape photo shapes,
 * 3.5 × 4.5 cm and widescreen. Plain shapes, not anyone's photo rules.
 */
export const CROP_ASPECTS = ['free', '1x1', '3x4', '4x3', '35x45', '16x9'] as const;
export type CropAspect = (typeof CROP_ASPECTS)[number];

/** Page sizes of JPG to PDF: A4, US Letter, or each page the size of its image. */
export const PDF_PAGE_SIZES = ['a4', 'letter', 'fit'] as const;
export type PdfPageSize = (typeof PDF_PAGE_SIZES)[number];

/**
 * How Compress PDF works: saved again without losing anything, or brought under a size limit,
 * with the pages saved as pictures when nothing else gets there (AGENTS.md §7).
 */
export const PDF_COMPRESS_MODES = ['lossless', 'target'] as const;
export type PdfCompressMode = (typeof PDF_COMPRESS_MODES)[number];

/**
 * How Split PDF cuts a file: each range typed becomes a PDF, each page becomes one, or the pages
 * typed are kept together in one PDF.
 */
export const PDF_SPLIT_MODES = ['ranges', 'each-page', 'extract'] as const;
export type PdfSplitMode = (typeof PDF_SPLIT_MODES)[number];

/** Engine-specific default settings; the discriminant selects the workspace UI. */
export type ToolDefaults =
  | {
      readonly engine: 'image-target-size';
      readonly maxKb: number;
      readonly minKb: number | null;
      readonly width: number | null;
      readonly height: number | null;
      readonly lockDimensions: boolean;
      readonly allowUpscale: boolean;
      readonly format: ImageOutputFormat;
      readonly dpi: number | null;
      /** 'shrink' keeps files at or under maxKb; 'grow' raises small files to at least minKb. */
      readonly goal: 'shrink' | 'grow';
    }
  | {
      readonly engine: 'signature';
      readonly maxKb: number;
      readonly minKb: number | null;
      readonly width: number | null;
      readonly height: number | null;
      readonly format: ImageOutputFormat;
      /** Grey level at or below which a pixel is ink; null finds it for each picture. */
      readonly threshold: number | null;
      readonly paddingPx: number;
      readonly dpi: number | null;
    }
  | {
      readonly engine: 'image-convert';
      readonly format: ImageOutputFormat;
      readonly quality: number;
    }
  | {
      readonly engine: 'image-crop';
      readonly aspect: CropAspect;
      readonly format: ImageOutputFormat;
      readonly quality: number;
    }
  | {
      readonly engine: 'image-dpi';
      readonly dpi: number;
      /** JPG quality (0–1) of files whose format cannot store a DPI, which are saved as JPG. */
      readonly quality: number;
    }
  | {
      readonly engine: 'image-name-date';
      readonly dateFormat: StripDateFormat;
      /** Share of the output height taken by the strip (NAME_DATE_STRIP limits). */
      readonly stripRatio: number;
      readonly maxKb: number | null;
    }
  | {
      readonly engine: 'passport-photo';
      /** JPG quality (0–1) for a preset that sets no file size; with one, the size decides. */
      readonly quality: number;
    }
  | { readonly engine: 'image-inspect' }
  | {
      readonly engine: 'pdf-compress';
      readonly mode: PdfCompressMode;
      readonly maxKb: number | null;
    }
  | {
      readonly engine: 'jpg-to-pdf';
      readonly pageSize: PdfPageSize;
      readonly marginMm: number;
      readonly maxKb: number | null;
    }
  | { readonly engine: 'pdf-to-jpg'; readonly dpi: number; readonly quality: number }
  | { readonly engine: 'pdf-merge' }
  | { readonly engine: 'pdf-split'; readonly mode: PdfSplitMode }
  | { readonly engine: 'age' }
  | { readonly engine: 'cgpa'; readonly formula: CgpaFormulaId | null };

export type ToolEngine = ToolDefaults['engine'];

export const CGPA_FORMULA_IDS = [
  'multiply-9-5',
  'multiply-10',
  'subtract-0-75-multiply-10',
  'custom',
] as const;
export type CgpaFormulaId = (typeof CGPA_FORMULA_IDS)[number];

/** percentage = multiplier × CGPA + offset */
export interface CgpaFormula {
  readonly multiplier: number;
  readonly offset: number;
}

/**
 * The fixed formulas people can choose; `custom` takes its numbers from the form. Which
 * university or board uses which formula is page content with official sources (AGENTS.md §5),
 * never something the engine assumes.
 */
export const CGPA_FORMULAS: Readonly<Record<Exclude<CgpaFormulaId, 'custom'>, CgpaFormula>> = {
  'multiply-9-5': { multiplier: 9.5, offset: 0 },
  'multiply-10': { multiplier: 10, offset: 0 },
  'subtract-0-75-multiply-10': { multiplier: 10, offset: -7.5 },
};

/** lucide-react icon names used by tools (mapped to components in packages/ui). */
export const TOOL_ICONS = [
  'scale',
  'user-square',
  'pen-line',
  'file-archive',
  'arrow-up-wide-narrow',
  'repeat',
  'crop',
  'printer',
  'calendar-plus',
  'contact',
  'search-check',
  'file-down',
  'file-image',
  'images',
  'files',
  'scissors',
  'cake',
  'percent',
] as const;
export type ToolIcon = (typeof TOOL_ICONS)[number];

export type ToolInput = 'image' | 'images' | 'pdf' | 'pdfs' | 'none';

export interface ToolDefinition {
  readonly slug: ToolSlug;
  readonly category: ToolCategory;
  /** Hubs that list this tool (the first one is used for breadcrumbs). */
  readonly hubs: readonly [Hub, ...Hub[]];
  readonly icon: ToolIcon;
  readonly input: ToolInput;
  /** Several files can be queued and downloaded together as a ZIP. */
  readonly batch: boolean;
  readonly defaults: ToolDefaults;
  /** Shows the exam/passport preset picker in the workspace. */
  readonly examPresets: boolean;
  readonly related: readonly ToolSlug[];
  /** Ads may appear on this tool's page (subject to the §9 rules). */
  readonly adEligible: boolean;
  /** Date the page content was last reviewed (ISO, changes only when content changes). */
  readonly lastReviewed: string;
  /** Home/hub ordering: lower appears first. */
  readonly popularity: number;
  /** English and Hinglish (Latin script) search terms for the command palette. */
  readonly searchTerms: readonly string[];
  /** Passport photo maker is hidden until at least one passport/visa preset is published. */
  readonly visibility: 'always' | 'requires-published-passport-presets';
}
