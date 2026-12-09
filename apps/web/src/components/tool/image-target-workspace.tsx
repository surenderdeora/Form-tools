'use client';

/**
 * The tools that aim at a file size (resize image to KB, photo resizer, image compressor,
 * increase image size; AGENTS.md §5–7): size, dimensions and format settings, and the engine's
 * `image` task for each file.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { IMAGE_OUTPUT_FORMATS } from '@formtools/shared/tools';
import { LENGTH_UNITS } from '@formtools/shared/units';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { SETTINGS_DEBOUNCE_MS, settingsKey, type FieldProblems } from '@/lib/tool/fields';
import {
  IMAGE_TARGET_FIELDS,
  IMAGE_TARGET_FITS,
  planImageTarget,
  type ImageTargetDefaults,
  type ImageTargetPlan,
  type ImageTargetSettings,
} from '@/lib/tool/image-target';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import { CheckField, ChoiceField, MoreSettings, NumberField, SelectField } from './controls';
import { useDebounced, useEngine, useToolQueue, useToolSettings } from './hooks';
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
  const settled = useDebounced(values, SETTINGS_DEBOUNCE_MS);
  const plan = useMemo(() => planImageTarget(settled, goal), [settled, goal]);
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
      ready={plan.ok}
      settings={<ImageTargetSettingsPanel values={values} set={set} plan={plan} goal={goal} />}
    />
  );
}

function ImageTargetSettingsPanel({
  values,
  set,
  plan,
  goal,
}: {
  readonly values: ImageTargetSettings;
  readonly set: <K extends keyof ImageTargetSettings>(
    name: K,
    value: ImageTargetSettings[K],
  ) => void;
  readonly plan: ImageTargetPlan;
  readonly goal: ImageTargetDefaults['goal'];
}) {
  const text = useWorkspaceText();
  const copy = text.messages.settings;
  const id = useId();
  const problems: FieldProblems<typeof IMAGE_TARGET_FIELDS> = plan.ok ? {} : plan.problems;
  // Sizes in cm, mm or inches need a DPI, so its field moves next to them.
  const physical = values.unit !== 'px';
  const dpiField = (
    <NumberField
      id={`${id}-dpi`}
      label={copy.dpi}
      value={values.dpi}
      onChange={(value) => {
        set('dpi', value);
      }}
      problem={problems.dpi}
      hint={copy.dpiHint}
      optional={!physical}
    />
  );
  let bytesHint: string | null = null;
  if (plan.ok) {
    const { minBytes, maxBytes } = plan.range;
    bytesHint =
      minBytes > 0
        ? text.format(copy.bytesRange, { min: text.number(minBytes), max: text.number(maxBytes) })
        : text.format(copy.bytesMax, { max: text.number(maxBytes) });
  }

  return (
    <>
      <fieldset>
        <legend className="text-sm font-semibold text-fg">{copy.fileSize}</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <NumberField
            id={`${id}-max`}
            label={copy.maxKb}
            value={values.maxKb}
            onChange={(value) => {
              set('maxKb', value);
            }}
            problem={problems.maxKb}
          />
          <NumberField
            id={`${id}-min`}
            label={copy.minKb}
            value={values.minKb}
            onChange={(value) => {
              set('minKb', value);
            }}
            problem={problems.minKb}
            optional={goal === 'shrink'}
          />
        </div>
        {bytesHint === null ? null : <p className="mt-2 text-xs text-fg-muted">{bytesHint}</p>}
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold text-fg">{copy.dimensions}</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <NumberField
            id={`${id}-width`}
            label={copy.width}
            value={values.width}
            onChange={(value) => {
              set('width', value);
            }}
            problem={problems.width}
            optional
          />
          <NumberField
            id={`${id}-height`}
            label={copy.height}
            value={values.height}
            onChange={(value) => {
              set('height', value);
            }}
            problem={problems.height}
            optional
          />
          <SelectField
            id={`${id}-unit`}
            label={copy.unit}
            value={values.unit}
            options={LENGTH_UNITS.map((unit) => ({ value: unit, label: copy.units[unit] }))}
            onChange={(value) => {
              set('unit', value);
            }}
            className="col-span-2"
          />
          {physical ? <div className="col-span-2">{dpiField}</div> : null}
        </div>
        <p className="mt-2 text-xs text-fg-muted">{copy.dimensionsHint}</p>
      </fieldset>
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
        {physical ? null : dpiField}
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
