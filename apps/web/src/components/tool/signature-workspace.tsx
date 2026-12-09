'use client';

/**
 * The signature resizer (AGENTS.md §5, §7): size, dimensions and format settings, the ink level
 * and the space around the ink, and the engine's `signature` task for the file.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { IMAGE_OUTPUT_FORMATS } from '@formtools/shared/tools';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { SETTINGS_DEBOUNCE_MS, settingsKey } from '@/lib/tool/fields';
import { imageBlobs } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import {
  planSignature,
  SIGNATURE_FIELDS,
  signatureView,
  toSignatureOutput,
  type SignatureOutput,
  type SignaturePlan,
  type SignatureProblems,
  type SignatureSettings,
} from '@/lib/tool/signature';
import { ChoiceField, MoreSettings, NumberField } from './controls';
import { useDebounced, useEngine, useToolQueue, useToolSettings } from './hooks';
import { DimensionFields, DpiField, FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function SignatureWorkspace({
  tool,
  defaults,
  maxBytes,
}: {
  readonly tool: string;
  readonly defaults: SignatureSettings;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(SIGNATURE_FIELDS, defaults);
  const settled = useDebounced(values, SETTINGS_DEBOUNCE_MS);
  const plan = useMemo(() => planSignature(settled), [settled]);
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
  const { store, items } = useToolQueue(imageBlobs, key, run);

  return (
    <ToolWorkspace
      tool={tool}
      input="image"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={signatureView}
      engine={engine}
      task="signature"
      ready={plan.ok}
      settings={<SignatureSettingsPanel values={values} set={set} plan={plan} />}
    />
  );
}

function SignatureSettingsPanel({
  values,
  set,
  plan,
}: {
  readonly values: SignatureSettings;
  readonly set: <K extends keyof SignatureSettings>(name: K, value: SignatureSettings[K]) => void;
  readonly plan: SignaturePlan;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  const problems: SignatureProblems = plan.ok ? {} : plan.problems;
  // Sizes in cm, mm or inches need a DPI, so its field joins them; with pixels it is advanced.
  const physical = values.unit !== 'px';
  const advancedProblem =
    problems.threshold !== undefined ||
    problems.paddingPx !== undefined ||
    (!physical && problems.dpi !== undefined);

  return (
    <>
      <FileSizeFields
        id={id}
        values={values}
        set={set}
        problems={problems}
        range={plan.ok ? plan.range : null}
        minOptional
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
