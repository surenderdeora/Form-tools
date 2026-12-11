'use client';

/**
 * The tools that aim at a file size (resize image to KB, photo resizer, image compressor,
 * increase image size; AGENTS.md §5–7): size, dimensions and format settings, and the engine's
 * `image` task for each file.
 */
import { useCallback, useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { settingsKey, visibleProblems, type FieldProblems } from '@/lib/tool/fields';
import {
  IMAGE_TARGET_FIELDS,
  IMAGE_TARGET_FITS,
  imageTargetFromPreset,
  planImageTarget,
  type ImageTargetDefaults,
  type ImageTargetSettings,
} from '@/lib/tool/image-target';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import type { PresetChoice } from '@/lib/tool/preset-choices';
import type { Runner } from '@/lib/tool/queue-store';
import { CheckField, MoreSettings, SelectField } from './controls';
import { useEngine, usePlan, useToolQueue, useToolSettings, type PresetPicking } from './hooks';
import { FormatField } from './output-fields';
import { PresetPicker } from './preset-picker';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function ImageTargetWorkspace({
  tool,
  batch,
  goal,
  defaults,
  maxBytes,
  choices,
  embedded = false,
}: {
  readonly tool: string;
  readonly batch: boolean;
  readonly goal: ImageTargetDefaults['goal'];
  readonly defaults: ImageTargetSettings;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
  /** Published exam, passport and visa specs the tool can make (ADR-0071). */
  readonly choices: readonly PresetChoice[];
  /**
   * One of several tools on a page (an exam's page, ADR-0071), set up by its defaults: its
   * settings stay out of the address, which belongs to the page.
   */
  readonly embedded?: boolean;
}) {
  const { values, set, presets } = useToolSettings(IMAGE_TARGET_FIELDS, defaults, {
    mirror: !embedded,
    presets: { choices, settingsOf: imageTargetFromPreset },
  });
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
  const liveKey = live.ok ? settingsKey(IMAGE_TARGET_FIELDS, values) : null;
  const { store, items } = useToolQueue(imageBlobs, key, run);

  return (
    <ToolWorkspace
      embedded={embedded}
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
        <ImageTargetSettingsPanel
          values={values}
          set={set}
          problems={visibleProblems(plan, live)}
          goal={goal}
          presets={presets}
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
  presets,
}: {
  readonly values: ImageTargetSettings;
  readonly set: <K extends keyof ImageTargetSettings>(
    name: K,
    value: ImageTargetSettings[K],
  ) => void;
  readonly problems: FieldProblems<typeof IMAGE_TARGET_FIELDS>;
  readonly goal: ImageTargetDefaults['goal'];
  readonly presets: PresetPicking;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  // Sizes in cm, mm or inches need a DPI, so its field joins them; with pixels it is advanced.
  const physical = values.unit !== 'px';

  return (
    <>
      {presets.choices.length === 0 ? null : <PresetPicker id={`${id}-preset`} picking={presets} />}
      <FileSizeFields
        id={id}
        values={values}
        set={set}
        problems={problems}
        minOptional={goal === 'shrink'}
      />
      <DimensionFields id={id} values={values} set={set} problems={problems} />
      <FormatField
        name={`${id}-format`}
        value={values.format}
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
