'use client';

/**
 * The image converter (AGENTS.md §5): the format, the quality of JPG and WebP, and the engine's
 * `image` task for each file at its own size.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import {
  CONVERT_FIELDS,
  planConvert,
  type ConvertProblems,
  type ConvertSettings,
} from '@/lib/tool/convert';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import { MoreSettings } from './controls';
import { useEngine, usePlan, useToolQueue, useToolSettings } from './hooks';
import { FormatField, QualityField } from './output-fields';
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
  const { settled, plan, live, ready } = usePlan(values, planConvert);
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
  const liveKey = live.ok ? settingsKey(CONVERT_FIELDS, values) : null;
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
      ready={ready}
      liveKey={liveKey}
      settings={
        <ConvertSettingsPanel values={values} set={set} problems={visibleProblems(plan, live)} />
      }
    />
  );
}

function ConvertSettingsPanel({
  values,
  set,
  problems,
}: {
  readonly values: ConvertSettings;
  readonly set: <K extends keyof ConvertSettings>(name: K, value: ConvertSettings[K]) => void;
  readonly problems: ConvertProblems;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();

  return (
    <>
      <FormatField
        name={`${id}-format`}
        value={values.format}
        onChange={(value) => {
          set('format', value);
        }}
      />
      <QualityField
        id={`${id}-quality`}
        format={values.format}
        value={values.quality}
        onChange={(value) => {
          set('quality', value);
        }}
        problem={problems.quality}
      />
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
