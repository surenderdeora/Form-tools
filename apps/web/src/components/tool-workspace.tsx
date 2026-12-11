/**
 * The workspace of a tool page (ADR-0064): the server picks the client component of the tool's
 * engine, so a page ships only its own tool's interface, and hands it the texts of the locale
 * and the settings the page starts with.
 */
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { Locale } from '@formtools/shared/i18n';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import {
  getTool,
  type SizePresetPage,
  type ToolDefaults,
  type ToolDefinition,
  type ToolEngine,
} from '@formtools/shared/tools';
import { ENGINE_ASSET_PATHS } from '@/lib/engine-assets';
import { presetChoicesFor } from '@/lib/presets';
import { AGE_DEFAULTS } from '@/lib/tool/age';
import { cgpaDefaults } from '@/lib/tool/cgpa';
import type { PresetPageTool } from '@/lib/preset-page';
import { compressPdfDefaults, compressPdfFromPreset } from '@/lib/tool/compress-pdf';
import { convertDefaults } from '@/lib/tool/convert';
import { cropDefaults } from '@/lib/tool/crop';
import { dpiDefaults } from '@/lib/tool/dpi';
import { imageTargetDefaults, imageTargetFromPreset } from '@/lib/tool/image-target';
import { jpgToPdfDefaults } from '@/lib/tool/jpg-to-pdf';
import { nameDateDefaults } from '@/lib/tool/name-date';
import { workspaceText } from '@/lib/tool/page-text';
import { pdfToJpgDefaults } from '@/lib/tool/pdf-to-jpg';
import type { PresetChoice } from '@/lib/tool/preset-choices';
import { signatureDefaults, signatureFromPreset } from '@/lib/tool/signature';
import { fixToolTable } from '@/lib/tool/size-check';
import { splitPdfDefaults } from '@/lib/tool/split-pdf';
import { AgeWorkspace } from './tool/age-workspace';
import { CgpaWorkspace } from './tool/cgpa-workspace';
import { CompressPdfWorkspace } from './tool/compress-pdf-workspace';
import { ConvertWorkspace } from './tool/convert-workspace';
import { CropWorkspace } from './tool/crop-workspace';
import { DpiWorkspace } from './tool/dpi-workspace';
import type { PdfLimits } from './tool/hooks';
import { ImageTargetWorkspace } from './tool/image-target-workspace';
import { JpgToPdfWorkspace, MergePdfWorkspace } from './tool/jpg-to-pdf-workspace';
import { NameDateWorkspace } from './tool/name-date-workspace';
import { PassportWorkspace } from './tool/passport-workspace';
import { PdfToJpgWorkspace } from './tool/pdf-to-jpg-workspace';
import { SignatureWorkspace } from './tool/signature-workspace';
import { SizeCheckWorkspace } from './tool/size-check-workspace';
import { SplitPdfWorkspace } from './tool/split-pdf-workspace';
import { WorkspaceTextProvider } from './tool/workspace-text';

interface WorkspaceInput<E extends ToolEngine> {
  readonly locale: Locale;
  readonly tool: ToolDefinition;
  readonly defaults: Extract<ToolDefaults, { readonly engine: E }>;
  readonly preset: SizePresetPage | null;
  readonly settings: PublicSettings;
  /** Published exam, passport and visa specs the tool can make (ADR-0071). */
  readonly choices: readonly PresetChoice[];
}

/** The image size checker, with the names, addresses and maximums of the tools it links to. */
async function SizeCheckSlot({
  locale,
  tool,
  maxBytes,
  choices,
}: {
  readonly locale: Locale;
  readonly tool: ToolDefinition;
  readonly maxBytes: number;
  readonly choices: readonly PresetChoice[];
}) {
  const t = await getTranslations({ locale });
  const fixTools = fixToolTable((slug) => {
    const { defaults } = getTool(slug);
    return {
      name: t(`tools.${slug}.name`),
      href: localizePath(locale, ROUTES.tool(slug)),
      maxKb: defaults.engine === 'image-target-size' ? defaults.maxKb : null,
    };
  });
  return (
    <SizeCheckWorkspace
      tool={tool.slug}
      batch={tool.batch}
      fixTools={fixTools}
      maxBytes={maxBytes}
      choices={choices}
    />
  );
}

/** The largest PDF on computers and on phones (AGENTS.md §7); the page picks one (ADR-0068). */
function pdfLimits(settings: PublicSettings): PdfLimits {
  return {
    desktop: settings.limits.pdfMaxBytesDesktop,
    mobile: settings.limits.pdfMaxBytesMobile,
  };
}

type WorkspaceTable = { readonly [E in ToolEngine]?: (input: WorkspaceInput<E>) => ReactNode };

/** The workspace of each engine; a page is generated only when its engine has one. */
const WORKSPACES: WorkspaceTable = {
  'image-target-size': ({ tool, defaults, preset, settings, choices }) => (
    <ImageTargetWorkspace
      tool={tool.slug}
      batch={tool.batch}
      goal={defaults.goal}
      defaults={imageTargetDefaults(defaults, preset)}
      maxBytes={settings.limits.imageMaxBytes}
      choices={choices}
    />
  ),
  'image-convert': ({ tool, defaults, settings }) => (
    <ConvertWorkspace
      tool={tool.slug}
      batch={tool.batch}
      defaults={convertDefaults(defaults)}
      maxBytes={settings.limits.imageMaxBytes}
    />
  ),
  'image-crop': ({ tool, defaults, settings }) => (
    <CropWorkspace
      tool={tool.slug}
      defaults={cropDefaults(defaults)}
      maxBytes={settings.limits.imageMaxBytes}
    />
  ),
  'image-dpi': ({ tool, defaults, settings }) => (
    <DpiWorkspace
      tool={tool.slug}
      batch={tool.batch}
      defaults={dpiDefaults(defaults)}
      quality={defaults.quality}
      maxBytes={settings.limits.imageMaxBytes}
    />
  ),
  signature: ({ tool, defaults, preset, settings, choices }) => (
    <SignatureWorkspace
      tool={tool.slug}
      defaults={signatureDefaults(defaults, preset)}
      maxBytes={settings.limits.imageMaxBytes}
      choices={choices}
    />
  ),
  'image-name-date': ({ tool, defaults, settings }) => (
    <NameDateWorkspace
      tool={tool.slug}
      defaults={nameDateDefaults(defaults)}
      fonts={ENGINE_ASSET_PATHS.fonts}
      maxBytes={settings.limits.imageMaxBytes}
    />
  ),
  'passport-photo': ({ tool, defaults, settings, choices }) => (
    <PassportWorkspace
      tool={tool.slug}
      defaults={defaults}
      maxBytes={settings.limits.imageMaxBytes}
      choices={choices}
    />
  ),
  'image-inspect': ({ locale, tool, settings, choices }) => (
    <SizeCheckSlot
      locale={locale}
      tool={tool}
      maxBytes={settings.limits.imageMaxBytes}
      choices={choices}
    />
  ),
  'pdf-compress': ({ tool, defaults, preset, settings, choices }) => (
    <CompressPdfWorkspace
      tool={tool.slug}
      defaults={compressPdfDefaults(defaults, preset)}
      pdfjs={ENGINE_ASSET_PATHS.pdfjs}
      limits={pdfLimits(settings)}
      choices={choices}
    />
  ),
  'jpg-to-pdf': ({ tool, defaults, settings }) => (
    <JpgToPdfWorkspace
      tool={tool.slug}
      defaults={jpgToPdfDefaults(defaults)}
      limits={pdfLimits(settings)}
      imageMaxBytes={settings.limits.imageMaxBytes}
    />
  ),
  'pdf-to-jpg': ({ tool, defaults, settings }) => (
    <PdfToJpgWorkspace
      tool={tool.slug}
      defaults={pdfToJpgDefaults(defaults)}
      pdfjs={ENGINE_ASSET_PATHS.pdfjs}
      limits={pdfLimits(settings)}
    />
  ),
  'pdf-merge': ({ tool, settings }) => (
    <MergePdfWorkspace tool={tool.slug} limits={pdfLimits(settings)} />
  ),
  'pdf-split': ({ tool, defaults, settings }) => (
    <SplitPdfWorkspace
      tool={tool.slug}
      defaults={splitPdfDefaults(defaults)}
      limits={pdfLimits(settings)}
    />
  ),
  age: () => <AgeWorkspace defaults={AGE_DEFAULTS} />,
  cgpa: ({ defaults }) => <CgpaWorkspace defaults={cgpaDefaults(defaults)} />,
};

export function hasWorkspace(tool: ToolDefinition): boolean {
  return WORKSPACES[tool.defaults.engine] !== undefined;
}

function renderWorkspace<E extends ToolEngine>(input: WorkspaceInput<E>): ReactNode {
  // The table is keyed by engine, so the entry for `E` takes an input of the same engine.
  const render = WORKSPACES[input.defaults.engine] as
    ((input: WorkspaceInput<E>) => ReactNode) | undefined;
  if (render === undefined) throw new Error(`No workspace for the tool ${input.tool.slug}`);
  return render(input);
}

export async function ToolWorkspaceSlot({
  locale,
  tool,
  preset,
  settings,
}: {
  readonly locale: Locale;
  readonly tool: ToolDefinition;
  readonly preset: SizePresetPage | null;
  readonly settings: PublicSettings;
}) {
  const [text, choices] = await Promise.all([
    workspaceText(locale),
    presetChoicesFor(locale, tool),
  ]);
  return (
    <WorkspaceTextProvider value={text}>
      {renderWorkspace({ locale, tool, defaults: tool.defaults, preset, settings, choices })}
    </WorkspaceTextProvider>
  );
}

interface PresetFileInput<E extends ToolEngine> {
  readonly tool: PresetPageTool;
  readonly defaults: Extract<ToolDefaults, { readonly engine: E }>;
  readonly choice: PresetChoice;
  readonly settings: PublicSettings;
}

type PresetFileTable = {
  readonly [E in ToolEngine]?: (input: PresetFileInput<E>) => ReactNode;
};

/** The workspace of each engine that makes files on preset pages, set up from one spec. */
const PRESET_FILE_WORKSPACES: PresetFileTable = {
  'image-target-size': ({ tool, defaults, choice, settings }) => (
    <ImageTargetWorkspace
      tool={tool}
      batch={false}
      goal={defaults.goal}
      defaults={{ ...imageTargetDefaults(defaults, null), ...imageTargetFromPreset(choice.spec) }}
      maxBytes={settings.limits.imageMaxBytes}
      choices={[]}
      embedded
    />
  ),
  signature: ({ tool, defaults, choice, settings }) => (
    <SignatureWorkspace
      tool={tool}
      defaults={{ ...signatureDefaults(defaults, null), ...signatureFromPreset(choice.spec) }}
      maxBytes={settings.limits.imageMaxBytes}
      choices={[]}
      embedded
    />
  ),
  'pdf-compress': ({ tool, defaults, choice, settings }) => (
    <CompressPdfWorkspace
      tool={tool}
      defaults={{ ...compressPdfDefaults(defaults, null), ...compressPdfFromPreset(choice.spec) }}
      pdfjs={ENGINE_ASSET_PATHS.pdfjs}
      limits={pdfLimits(settings)}
      choices={[]}
      embedded
    />
  ),
  'passport-photo': ({ tool, defaults, choice, settings }) => (
    <PassportWorkspace
      tool={tool}
      defaults={defaults}
      maxBytes={settings.limits.imageMaxBytes}
      choices={[]}
      fixed={choice}
    />
  ),
};

/** Whether a tool can make a file on a preset's page. */
export function hasPresetFileWorkspace(tool: ToolDefinition): boolean {
  return PRESET_FILE_WORKSPACES[tool.defaults.engine] !== undefined;
}

function renderPresetFile<E extends ToolEngine>(input: PresetFileInput<E>): ReactNode {
  // The table is keyed by engine, so the entry for `E` takes an input of the same engine.
  const render = PRESET_FILE_WORKSPACES[input.defaults.engine] as
    ((input: PresetFileInput<E>) => ReactNode) | undefined;
  if (render === undefined) throw new Error(`No preset file workspace for the tool ${input.tool}`);
  return render(input);
}

/**
 * A tool on a preset's page (ADR-0071, ADR-0072), set up from one file's spec: no picker, and its
 * settings stay out of the address, which belongs to the page. Inside the page's
 * `WorkspaceTextProvider`, shared by every tool on it.
 */
export function PresetFileWorkspace({
  tool,
  choice,
  settings,
}: {
  readonly tool: PresetPageTool;
  readonly choice: PresetChoice;
  readonly settings: PublicSettings;
}): ReactNode {
  return renderPresetFile({ tool, defaults: getTool(tool).defaults, choice, settings });
}
