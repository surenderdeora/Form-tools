/**
 * The workspace of a tool page (ADR-0064): the server picks the client component of the tool's
 * engine, so a page ships only its own tool's interface, and hands it the texts of the locale
 * and the settings the page starts with.
 */
import type { ReactNode } from 'react';
import type { Locale } from '@formtools/shared/i18n';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import type {
  SizePresetPage,
  ToolDefaults,
  ToolDefinition,
  ToolEngine,
} from '@formtools/shared/tools';
import { convertDefaults } from '@/lib/tool/convert';
import { dpiDefaults } from '@/lib/tool/dpi';
import { imageTargetDefaults } from '@/lib/tool/image-target';
import { workspaceText } from '@/lib/tool/page-text';
import { signatureDefaults } from '@/lib/tool/signature';
import { ConvertWorkspace } from './tool/convert-workspace';
import { DpiWorkspace } from './tool/dpi-workspace';
import { ImageTargetWorkspace } from './tool/image-target-workspace';
import { SignatureWorkspace } from './tool/signature-workspace';
import { WorkspaceTextProvider } from './tool/workspace-text';

interface WorkspaceInput<E extends ToolEngine> {
  readonly tool: ToolDefinition;
  readonly defaults: Extract<ToolDefaults, { readonly engine: E }>;
  readonly preset: SizePresetPage | null;
  readonly settings: PublicSettings;
}

type WorkspaceTable = { readonly [E in ToolEngine]?: (input: WorkspaceInput<E>) => ReactNode };

/** The workspace of each engine; a page is generated only when its engine has one. */
const WORKSPACES: WorkspaceTable = {
  'image-target-size': ({ tool, defaults, preset, settings }) => (
    <ImageTargetWorkspace
      tool={tool.slug}
      batch={tool.batch}
      goal={defaults.goal}
      defaults={imageTargetDefaults(defaults, preset)}
      maxBytes={settings.limits.imageMaxBytes}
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
  'image-dpi': ({ tool, defaults, settings }) => (
    <DpiWorkspace
      tool={tool.slug}
      batch={tool.batch}
      defaults={dpiDefaults(defaults)}
      quality={defaults.quality}
      maxBytes={settings.limits.imageMaxBytes}
    />
  ),
  signature: ({ tool, defaults, preset, settings }) => (
    <SignatureWorkspace
      tool={tool.slug}
      defaults={signatureDefaults(defaults, preset)}
      maxBytes={settings.limits.imageMaxBytes}
    />
  ),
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
  return (
    <WorkspaceTextProvider value={await workspaceText(locale)}>
      {renderWorkspace({ tool, defaults: tool.defaults, preset, settings })}
    </WorkspaceTextProvider>
  );
}
