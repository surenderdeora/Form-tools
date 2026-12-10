'use client';

/**
 * The image size checker (AGENTS.md §5, ADR-0065): what the form asks for (size in KB, pixels,
 * DPI and format, each optional) and the engine's `check` task for each file, which reads the
 * file's own bytes and changes nothing. A report replaces the usual result card.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import type { PresetChoice } from '@/lib/tool/preset-choices';
import type { Runner } from '@/lib/tool/queue-store';
import {
  CHECK_FORMAT_KINDS,
  CHECK_FORMATS,
  planSizeCheck,
  SIZE_CHECK_DEFAULTS,
  SIZE_CHECK_FIELDS,
  sizeCheckBlobs,
  sizeCheckFromPreset,
  sizeCheckView,
  type CheckFormat,
  type FixTools,
  type SizeCheckOutput,
  type SizeCheckProblems,
  type SizeCheckSettings,
} from '@/lib/tool/size-check';
import { ChoiceField } from './controls';
import { useEngine, usePlan, useToolQueue, useToolSettings, type PresetPicking } from './hooks';
import { PresetPicker } from './preset-picker';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function SizeCheckWorkspace({
  tool,
  batch,
  fixTools,
  maxBytes,
  choices,
}: {
  readonly tool: string;
  readonly batch: boolean;
  /** The tools a report links to, to fix what failed. */
  readonly fixTools: FixTools;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
  /** Published exam, passport and visa specs to check against (ADR-0071). */
  readonly choices: readonly PresetChoice[];
}) {
  const { values, set, presets } = useToolSettings(SIZE_CHECK_FIELDS, SIZE_CHECK_DEFAULTS, {
    presets: { choices, settingsOf: sizeCheckFromPreset },
  });
  const { settled, plan, live, ready } = usePlan(values, planSizeCheck);
  const engine = useEngine();
  const run = useMemo((): Runner<SizeCheckOutput> | null => {
    if (!plan.ok) return null;
    const { requirements } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await client.run(
        'check',
        { file: bytes, requirements, maxBytes },
        { signal, onProgress },
      );
      // The report keeps the settings it was made with, which its link to a fix carries on.
      return result.ok ? ok({ verdict: result.value, settings: settled }) : result;
    };
  }, [plan, engine, maxBytes, settled]);
  const key = plan.ok ? settingsKey(SIZE_CHECK_FIELDS, settled) : null;
  const liveKey = live.ok ? settingsKey(SIZE_CHECK_FIELDS, values) : null;
  const { store, items } = useToolQueue(sizeCheckBlobs, key, run);
  const view = useMemo(() => sizeCheckView(fixTools), [fixTools]);

  return (
    <ToolWorkspace
      tool={tool}
      input={batch ? 'images' : 'image'}
      batch={batch}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={view}
      engine={engine}
      task="check"
      ready={ready}
      liveKey={liveKey}
      produces="report"
      settings={
        <SizeCheckSettingsPanel
          values={values}
          set={set}
          problems={visibleProblems(plan, live)}
          presets={presets}
        />
      }
    />
  );
}

/** "Any format", or the formats a choice accepts as the verdict names them ("JPG / PNG"). */
function formatLabel(format: CheckFormat, anyFormat: string): string {
  const kinds = CHECK_FORMAT_KINDS[format];
  return kinds === null ? anyFormat : kinds.map((kind) => KIND_LABELS[kind]).join(' / ');
}

function SizeCheckSettingsPanel({
  values,
  set,
  problems,
  presets,
}: {
  readonly values: SizeCheckSettings;
  readonly set: <K extends keyof SizeCheckSettings>(name: K, value: SizeCheckSettings[K]) => void;
  readonly problems: SizeCheckProblems;
  readonly presets: PresetPicking;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();

  return (
    <>
      {presets.choices.length === 0 ? null : <PresetPicker id={`${id}-preset`} picking={presets} />}
      <FileSizeFields id={id} values={values} set={set} problems={problems} minOptional check />
      <DimensionFields id={id} values={values} set={set} problems={problems} check />
      {/* With cm, mm or inches the dimensions bring the DPI field; forms ask for it alone too. */}
      {values.unit === 'px' ? (
        <DpiField
          id={`${id}-dpi`}
          value={values.dpi}
          onChange={(value) => {
            set('dpi', value);
          }}
          problem={problems.dpi}
          optional
          hint={copy.checkDpiHint}
        />
      ) : null}
      <ChoiceField
        name={`${id}-format`}
        legend={copy.format}
        value={values.format}
        options={CHECK_FORMATS.map((format) => ({
          value: format,
          label: formatLabel(format, copy.anyFormat),
        }))}
        onChange={(value) => {
          set('format', value);
        }}
      />
    </>
  );
}
