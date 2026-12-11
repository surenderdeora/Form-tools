'use client';

/**
 * The signature resizer (AGENTS.md §5, §7): size, dimensions and format settings, the ink level
 * and the space around the ink, and the engine's `signature` task for the file.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import { imageBlobs } from '@/lib/tool/image-output';
import type { PresetChoice } from '@/lib/tool/preset-choices';
import type { Runner } from '@/lib/tool/queue-store';
import {
  planSignature,
  SIGNATURE_FIELDS,
  signatureFromPreset,
  signatureView,
  toSignatureOutput,
  type SignatureOutput,
  type SignatureProblems,
  type SignatureSettings,
} from '@/lib/tool/signature';
import { MoreSettings, NumberField } from './controls';
import { useEngine, usePlan, useToolQueue, useToolSettings, type PresetPicking } from './hooks';
import { FormatField } from './output-fields';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { PresetPicker } from './preset-picker';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function SignatureWorkspace({
  tool,
  defaults,
  maxBytes,
  choices,
  embedded = false,
}: {
  readonly tool: string;
  readonly defaults: SignatureSettings;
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
  const { values, set, presets } = useToolSettings(SIGNATURE_FIELDS, defaults, {
    mirror: !embedded,
    presets: { choices, settingsOf: signatureFromPreset },
  });
  const { settled, plan, live, ready } = usePlan(values, planSignature);
  const engine = useEngine();
  const run = useMemo((): Runner<SignatureOutput> | null => {
    if (!plan.ok) return null;
    const { job } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await client.run(
        'signature',
        { file: bytes, job, maxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toSignatureOutput(result.value, tool)) : result;
    };
  }, [plan, engine, maxBytes, tool]);
  const key = plan.ok ? settingsKey(SIGNATURE_FIELDS, settled) : null;
  const liveKey = live.ok ? settingsKey(SIGNATURE_FIELDS, values) : null;
  const { store, items } = useToolQueue(imageBlobs, key, run);

  return (
    <ToolWorkspace
      embedded={embedded}
      tool={tool}
      input="image"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={signatureView}
      engine={engine}
      task="signature"
      ready={ready}
      liveKey={liveKey}
      settings={
        <SignatureSettingsPanel
          values={values}
          set={set}
          problems={visibleProblems(plan, live)}
          presets={presets}
        />
      }
    />
  );
}

function SignatureSettingsPanel({
  values,
  set,
  problems,
  presets,
}: {
  readonly values: SignatureSettings;
  readonly set: <K extends keyof SignatureSettings>(name: K, value: SignatureSettings[K]) => void;
  readonly problems: SignatureProblems;
  readonly presets: PresetPicking;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  // Sizes in cm, mm or inches need a DPI, so its field joins them; with pixels it is advanced.
  const physical = values.unit !== 'px';
  const advancedProblem =
    problems.threshold !== undefined ||
    problems.paddingPx !== undefined ||
    (!physical && problems.dpi !== undefined);

  return (
    <>
      {presets.choices.length === 0 ? null : <PresetPicker id={`${id}-preset`} picking={presets} />}
      <FileSizeFields id={id} values={values} set={set} problems={problems} minOptional />
      <DimensionFields id={id} values={values} set={set} problems={problems} />
      <FormatField
        name={`${id}-format`}
        value={values.format}
        onChange={(value) => {
          set('format', value);
        }}
      />
      <MoreSettings summary={copy.advanced} reveal={advancedProblem}>
        <NumberField
          id={`${id}-ink`}
          label={copy.inkLevel}
          value={values.threshold}
          onChange={(value) => {
            set('threshold', value);
          }}
          problem={problems.threshold}
          hint={copy.inkLevelHint}
          optional
        />
        <NumberField
          id={`${id}-pad`}
          label={copy.padding}
          value={values.paddingPx}
          onChange={(value) => {
            set('paddingPx', value);
          }}
          problem={problems.paddingPx}
          hint={copy.paddingHint}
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
      </MoreSettings>
    </>
  );
}
