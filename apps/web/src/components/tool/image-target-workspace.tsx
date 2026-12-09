'use client';

/**
 * The tools that aim at a file size (resize image to KB, photo resizer, image compressor,
 * increase image size; AGENTS.md §5–7): size, dimensions and format settings, and the engine's
 * `image` task for each file.
 */
import { useCallback, useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { IMAGE_OUTPUT_FORMATS } from '@formtools/shared/tools';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { settingsKey, visibleProblems, type FieldProblems } from '@/lib/tool/fields';
import {
  IMAGE_TARGET_FIELDS,
  IMAGE_TARGET_FITS,
  planImageTarget,
  type ImageTargetDefaults,
  type ImageTargetSettings,
} from '@/lib/tool/image-target';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import { CheckField, ChoiceField, MoreSettings, SelectField } from './controls';
import { useEngine, usePlan, useToolQueue, useToolSettings } from './hooks';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function ImageTargetWorkspace({
  tool,
  batch,
  goal,
  defaults,
  maxBytes,
}: {
  readonly tool: string;
  readonly batch: boolean;
  readonly goal: ImageTargetDefaults['goal'];
  readonly defaults: ImageTargetSettings;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(IMAGE_TARGET_FIELDS, defaults);
  const makePlan = useCallback(
    (settings: ImageTargetSettings) => planImageTarget(settings, goal),
    [goal],
  );
  const { settled, plan, live, ready } = usePlan(values, makePlan);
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
  const key = plan.ok ? settingsKey(IMAGE_TARGET_FIELDS, settled) : null;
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
      settings={
        <ImageTargetSettingsPanel
          values={values}
          set={set}
          problems={visibleProblems(plan, live)}
          goal={goal}
        />
      }
    />
  );
}

function ImageTargetSettingsPanel({
  values,
  set,
  problems,
  goal,
}: {
  readonly values: ImageTargetSettings;
  readonly set: <K extends keyof ImageTargetSettings>(
    name: K,
    value: ImageTargetSettings[K],
  ) => void;
  readonly problems: FieldProblems<typeof IMAGE_TARGET_FIELDS>;
  readonly goal: ImageTargetDefaults['goal'];
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  // Sizes in cm, mm or inches need a DPI, so its field joins them; with pixels it is advanced.
  const physical = values.unit !== 'px';

  return (
    <>
      <FileSizeFields
        id={id}
        values={values}
        set={set}
        problems={problems}
        minOptional={goal === 'shrink'}
      />
      <DimensionFields id={id} values={values} set={set} problems={problems} />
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
      <MoreSettings summary={copy.advanced} reveal={!physical && problems.dpi !== undefined}>
        {physical ? null : (
          <DpiField
            id={`${id}-dpi`}
            value={values.dpi}
            onChange={(value) => {
              set('dpi', value);
            }}
            problem={problems.dpi}
            optional
          />
        )}
        <CheckField
          id={`${id}-exact`}
          label={copy.lockDimensions}
          hint={copy.lockDimensionsHint}
          checked={values.lockDimensions}
          onChange={(checked) => {
            set('lockDimensions', checked);
          }}
        />
        <CheckField
          id={`${id}-enlarge`}
          label={copy.allowUpscale}
          checked={values.allowUpscale}
          onChange={(checked) => {
            set('allowUpscale', checked);
          }}
        />
        <SelectField
          id={`${id}-fit`}
          label={copy.fit}
          value={values.fit}
          options={IMAGE_TARGET_FITS.map((fit) => ({ value: fit, label: copy.fits[fit] }))}
          onChange={(value) => {
            set('fit', value);
          }}
        />
      </MoreSettings>
    </>
  );
}
