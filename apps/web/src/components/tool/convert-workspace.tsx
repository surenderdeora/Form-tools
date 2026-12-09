'use client';

/**
 * The image converter (AGENTS.md §5): the format, the quality of JPG and WebP, and the engine's
 * `image` task for each file at its own size.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { IMAGE_OUTPUT_FORMATS } from '@formtools/shared/tools';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import {
  CONVERT_FIELDS,
  planConvert,
  usesQuality,
  type ConvertPlan,
  type ConvertProblems,
  type ConvertSettings,
} from '@/lib/tool/convert';
import { SETTINGS_DEBOUNCE_MS, settingsKey } from '@/lib/tool/fields';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import { ChoiceField, MoreSettings, NumberField } from './controls';
import { useDebounced, useEngine, useToolQueue, useToolSettings } from './hooks';
import { DpiField } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function ConvertWorkspace({
  tool,
  batch,
  defaults,
  maxBytes,
}: {
  readonly tool: string;
  readonly batch: boolean;
  readonly defaults: ConvertSettings;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(CONVERT_FIELDS, defaults);
  const settled = useDebounced(values, SETTINGS_DEBOUNCE_MS);
  const plan = useMemo(() => planConvert(settled), [settled]);
  const engine = useEngine();
  const run = useMemo((): Runner<ImageOutput> | null => {
    if (!plan.ok) return null;
    const { job } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await client.run(
        'image',
        { file: bytes, job, maxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toImageOutput(result.value, tool)) : result;
    };
  }, [plan, engine, maxBytes, tool]);
  const key = plan.ok ? settingsKey(CONVERT_FIELDS, settled) : null;
  const { store, items } = useToolQueue(imageBlobs, key, run);

  return (
    <ToolWorkspace
      tool={tool}
      input={batch ? 'images' : 'image'}
      batch={batch}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={imageView}
      engine={engine}
      task="image"
      ready={plan.ok}
      settings={<ConvertSettingsPanel values={values} set={set} plan={plan} />}
    />
  );
}

function ConvertSettingsPanel({
  values,
  set,
  plan,
}: {
  readonly values: ConvertSettings;
  readonly set: <K extends keyof ConvertSettings>(name: K, value: ConvertSettings[K]) => void;
  readonly plan: ConvertPlan;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  const problems: ConvertProblems = plan.ok ? {} : plan.problems;

  return (
    <>
      <ChoiceField
        name={`${id}-format`}
        legend={copy.format}
        value={values.format}
        options={IMAGE_OUTPUT_FORMATS.map((format) => ({
          value: format,
          label: KIND_LABELS[format],
        }))}
        onChange={(value) => {
          set('format', value);
        }}
      />
      {usesQuality(values.format) ? (
        <NumberField
          id={`${id}-quality`}
          label={copy.quality}
          value={values.quality}
          onChange={(value) => {
            set('quality', value);
          }}
          problem={problems.quality}
          hint={copy.qualityHint}
        />
      ) : (
        <p className="text-sm text-fg-muted">{copy.pngLossless}</p>
      )}
      <MoreSettings summary={copy.advanced} reveal={problems.dpi !== undefined}>
        <DpiField
          id={`${id}-dpi`}
          value={values.dpi}
          onChange={(value) => {
            set('dpi', value);
          }}
          problem={problems.dpi}
          optional
          hint={copy.dpiWriteHint}
        />
      </MoreSettings>
    </>
  );
}
