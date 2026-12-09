'use client';

/**
 * Add name and date on photo (AGENTS.md §5, §7, ADR-0066): the text printed under the photo, the
 * size settings, and the engine's `nameDate` task, which loads the site's fonts before drawing.
 * The name and the date stay in this component's state, never in the address.
 */
import { useId, useMemo, useState } from 'react';
import { localDayKey } from '@formtools/shared/dates';
import { ok } from '@formtools/shared/result';
import { IMAGE_OUTPUT_FORMATS, STRIP_DATE_FORMATS } from '@formtools/shared/tools';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { absoluteFonts, type EngineFonts } from '@/lib/tool/engine-urls';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import {
  EMPTY_STRIP_INPUT,
  NAME_DATE_FIELDS,
  nameDateKey,
  planDraft,
  shownProblems,
  type NameDateProblems,
  type NameDateSettings,
  type StripInput,
} from '@/lib/tool/name-date';
import type { Runner } from '@/lib/tool/queue-store';
import {
  CheckField,
  ChoiceField,
  DateField,
  MoreSettings,
  NumberField,
  TextField,
} from './controls';
import { useEngine, usePlan, useToolQueue, useToolSettings } from './hooks';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function NameDateWorkspace({
  tool,
  defaults,
  fonts,
  maxBytes,
}: {
  readonly tool: string;
  readonly defaults: NameDateSettings;
  /** Site paths of the fonts the text is drawn with. */
  readonly fonts: EngineFonts;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(NAME_DATE_FIELDS, defaults);
  const [input, setInput] = useState<StripInput>(EMPTY_STRIP_INPUT);
  const draft = useMemo(() => ({ values, input }), [values, input]);
  const { settled, plan, live, ready } = usePlan(draft, planDraft);
  const engine = useEngine();
  const run = useMemo((): Runner<ImageOutput> | null => {
    if (!plan.ok) return null;
    const { job } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await client.run(
        'nameDate',
        { file: bytes, job, fonts: absoluteFonts(fonts, window.location.href), maxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toImageOutput(result.value, tool)) : result;
    };
  }, [plan, engine, fonts, maxBytes, tool]);
  const key = plan.ok ? nameDateKey(settingsKey(NAME_DATE_FIELDS, settled.values), plan.job) : null;
  const { store, items } = useToolQueue(imageBlobs, key, run);

  return (
    <ToolWorkspace
      tool={tool}
      input="image"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={imageView}
      engine={engine}
      task="nameDate"
      ready={ready}
      settings={
        <NameDateSettingsPanel
          values={values}
          set={set}
          input={input}
          setInput={setInput}
          problems={shownProblems(visibleProblems(plan, live), items.length > 0)}
        />
      }
    />
  );
}

function NameDateSettingsPanel({
  values,
  set,
  input,
  setInput,
  problems,
}: {
  readonly values: NameDateSettings;
  readonly set: <K extends keyof NameDateSettings>(name: K, value: NameDateSettings[K]) => void;
  readonly input: StripInput;
  readonly setInput: (update: (previous: StripInput) => StripInput) => void;
  readonly problems: NameDateProblems;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  // Sizes in cm, mm or inches need a DPI, so its field joins them; with pixels it is advanced.
  const physical = values.unit !== 'px';

  return (
    <>
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-fg">{copy.stripText}</legend>
        <TextField
          id={`${id}-name`}
          label={copy.name}
          value={input.name}
          onChange={(name) => {
            setInput((previous) => ({ ...previous, name }));
          }}
          problem={problems.name}
          hint={copy.nameHint}
        />
        <DateField
          id={`${id}-date`}
          label={copy.date}
          value={input.date}
          onChange={(date) => {
            setInput((previous) => ({ ...previous, date }));
          }}
          problem={problems.date}
          hint={copy.dateHint}
          today={localDayKey}
        />
        <ChoiceField
          name={`${id}-date-format`}
          legend={copy.dateFormat}
          value={values.dateFormat}
          options={STRIP_DATE_FORMATS.map((format) => ({ value: format, label: format }))}
          onChange={(value) => {
            set('dateFormat', value);
          }}
        />
      </fieldset>
      <FileSizeFields id={id} values={values} set={set} problems={problems} minOptional />
      <DimensionFields
        id={id}
        values={values}
        set={set}
        problems={problems}
        hint={copy.stripDimensionsHint}
      />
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
      <MoreSettings
        summary={copy.advanced}
        reveal={problems.stripPercent !== undefined || (!physical && problems.dpi !== undefined)}
      >
        <NumberField
          id={`${id}-strip`}
          label={copy.stripHeight}
          value={values.stripPercent}
          onChange={(value) => {
            set('stripPercent', value);
          }}
          problem={problems.stripPercent}
          hint={copy.stripHeightHint}
        />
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
      </MoreSettings>
    </>
  );
}
