'use client';

/**
 * Change image DPI (AGENTS.md §5, §7): the DPI to write, and for each file the engine's `dpi`
 * task (JPG and PNG, rewritten without encoding again) or its `image` task (other formats,
 * saved as JPG with the DPI).
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { detectFileKind } from '@formtools/tool-engine/core/detect';
import {
  convertedOutput,
  DPI_FIELDS,
  dpiView,
  planDpi,
  rewrittenOutput,
  type DpiOutput,
  type DpiPlan,
  type DpiSettings,
} from '@/lib/tool/dpi';
import { SETTINGS_DEBOUNCE_MS, settingsKey } from '@/lib/tool/fields';
import { imageBlobs } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import { useDebounced, useEngine, useToolQueue, useToolSettings } from './hooks';
import { DpiField } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function DpiWorkspace({
  tool,
  batch,
  defaults,
  quality,
  maxBytes,
}: {
  readonly tool: string;
  readonly batch: boolean;
  readonly defaults: DpiSettings;
  /** JPG quality of files whose format cannot store a DPI. */
  readonly quality: number;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(DPI_FIELDS, defaults);
  const settled = useDebounced(values, SETTINGS_DEBOUNCE_MS);
  const plan = useMemo(() => planDpi(settled, quality), [settled, quality]);
  const engine = useEngine();
  const run = useMemo((): Runner<DpiOutput> | null => {
    if (!plan.ok) return null;
    const { dpi, conversion } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const kind = detectFileKind(bytes);
      if (kind === 'jpeg' || kind === 'png') {
        const rewritten = await client.run(
          'dpi',
          { file: bytes, dpi, maxBytes },
          { signal, onProgress },
        );
        return rewritten.ok ? ok(rewrittenOutput(rewritten.value, tool)) : rewritten;
      }
      // Other formats (and files that are no image, which the task refuses) go through the
      // image task, which saves them as JPG with the DPI.
      const converted = await client.run(
        'image',
        { file: bytes, job: conversion, maxBytes },
        { signal, onProgress },
      );
      return converted.ok ? ok(convertedOutput(converted.value, tool)) : converted;
    };
  }, [plan, engine, maxBytes, tool]);
  const key = plan.ok ? settingsKey(DPI_FIELDS, settled) : null;
  const { store, items } = useToolQueue(imageBlobs, key, run);

  return (
    <ToolWorkspace
      tool={tool}
      input={batch ? 'images' : 'image'}
      batch={batch}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={dpiView}
      engine={engine}
      task="dpi"
      ready={plan.ok}
      settings={<DpiSettingsPanel values={values} set={set} plan={plan} />}
    />
  );
}

function DpiSettingsPanel({
  values,
  set,
  plan,
}: {
  readonly values: DpiSettings;
  readonly set: <K extends keyof DpiSettings>(name: K, value: DpiSettings[K]) => void;
  readonly plan: DpiPlan;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  return (
    <DpiField
      id={`${id}-dpi`}
      value={values.dpi}
      onChange={(value) => {
        set('dpi', value);
      }}
      problem={plan.ok ? undefined : plan.problems.dpi}
      optional={false}
      hint={copy.dpiWriteHint}
    />
  );
}
