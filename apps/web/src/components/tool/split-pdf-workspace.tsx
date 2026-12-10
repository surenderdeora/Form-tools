'use client';

/**
 * Split PDF (AGENTS.md §5, ADR-0068): the engine's `pdfSplit` task cuts the PDF into ranges, into
 * single pages, or keeps the pages typed in one PDF; the parts download one by one or as a ZIP.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { PDF_SPLIT_MODES } from '@formtools/shared/tools';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import type { Runner } from '@/lib/tool/queue-store';
import {
  planSplitPdf,
  SPLIT_PDF_FIELDS,
  splitBlobs,
  splitView,
  toSplitOutput,
  type SplitOutput,
  type SplitPdfProblems,
  type SplitPdfSettings,
} from '@/lib/tool/split-pdf';
import { ChoiceField, PagesField } from './controls';
import {
  useEngine,
  usePdfMaxBytes,
  usePlan,
  useToolQueue,
  useToolSettings,
  type PdfLimits,
} from './hooks';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function SplitPdfWorkspace({
  tool,
  defaults,
  limits,
}: {
  readonly tool: string;
  readonly defaults: SplitPdfSettings;
  /** Largest PDF accepted on computers and on phones (Settings → limits). */
  readonly limits: PdfLimits;
}) {
  const maxBytes = usePdfMaxBytes(limits);
  const { values, set } = useToolSettings(SPLIT_PDF_FIELDS, defaults);
  const { settled, plan, live, ready } = usePlan(values, planSplitPdf);
  const engine = useEngine();
  const run = useMemo((): Runner<SplitOutput> | null => {
    if (!plan.ok) return null;
    const split = plan.plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await client.run(
        'pdfSplit',
        { file: bytes, plan: split, maxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toSplitOutput(result.value, tool)) : result;
    };
  }, [plan, engine, maxBytes, tool]);
  const key = plan.ok ? settingsKey(SPLIT_PDF_FIELDS, settled) : null;
  const liveKey = live.ok ? settingsKey(SPLIT_PDF_FIELDS, values) : null;
  const { store, items } = useToolQueue(splitBlobs, key, run);

  return (
    <ToolWorkspace
      tool={tool}
      input="pdf"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={splitView}
      engine={engine}
      task="pdfSplit"
      ready={ready}
      liveKey={liveKey}
      settings={
        <SplitPdfSettingsPanel values={values} set={set} problems={visibleProblems(plan, live)} />
      }
    />
  );
}

function SplitPdfSettingsPanel({
  values,
  set,
  problems,
}: {
  readonly values: SplitPdfSettings;
  readonly set: <K extends keyof SplitPdfSettings>(name: K, value: SplitPdfSettings[K]) => void;
  readonly problems: SplitPdfProblems;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  const keep = values.mode === 'extract';
  return (
    <>
      <ChoiceField
        name={`${id}-mode`}
        legend={copy.splitMode}
        value={values.mode}
        options={PDF_SPLIT_MODES.map((mode) => ({ value: mode, label: copy.splitModes[mode] }))}
        onChange={(mode) => {
          set('mode', mode);
        }}
        wrap
      />
      {values.mode === 'each-page' ? (
        <p className="text-sm text-fg-muted">{copy.eachPageHint}</p>
      ) : (
        <PagesField
          id={`${id}-pages`}
          label={keep ? copy.keepPages : copy.ranges}
          value={values.pages}
          onChange={(value) => {
            set('pages', value);
          }}
          problem={problems.pages}
          hint={keep ? copy.keepPagesHint : copy.rangesHint}
        />
      )}
    </>
  );
}
