'use client';

/**
 * The image size checker (AGENTS.md §5, ADR-0065): what the form asks for (size in KB, pixels,
 * DPI and format, each optional) and the engine's `check` task for each file, which reads the
 * file's own bytes and changes nothing. A report replaces the usual result card.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { SETTINGS_DEBOUNCE_MS, settingsKey } from '@/lib/tool/fields';
import type { Runner } from '@/lib/tool/queue-store';
import {
  CHECK_FORMAT_KINDS,
  CHECK_FORMATS,
  planSizeCheck,
  SIZE_CHECK_DEFAULTS,
  SIZE_CHECK_FIELDS,
  sizeCheckBlobs,
  sizeCheckView,
  type CheckFormat,
  type FixTools,
  type SizeCheckOutput,
  type SizeCheckPlan,
  type SizeCheckProblems,
  type SizeCheckSettings,
} from '@/lib/tool/size-check';
import { ChoiceField } from './controls';
import { useDebounced, useEngine, useToolQueue, useToolSettings } from './hooks';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function SizeCheckWorkspace({
  tool,
  batch,
  fixTools,
  maxBytes,
}: {
  readonly tool: string;
  readonly batch: boolean;
  /** The tools a report links to, to fix what failed. */
  readonly fixTools: FixTools;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(SIZE_CHECK_FIELDS, SIZE_CHECK_DEFAULTS);
  const settled = useDebounced(values, SETTINGS_DEBOUNCE_MS);
  const plan = useMemo(() => planSizeCheck(settled), [settled]);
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
      ready={plan.ok}
      produces="report"
      settings={<SizeCheckSettingsPanel values={values} set={set} plan={plan} />}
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
  plan,
}: {
  readonly values: SizeCheckSettings;
  readonly set: <K extends keyof SizeCheckSettings>(name: K, value: SizeCheckSettings[K]) => void;
  readonly plan: SizeCheckPlan;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  const problems: SizeCheckProblems = plan.ok ? {} : plan.problems;

  return (
    <>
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
