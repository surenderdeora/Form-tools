'use client';

/**
 * PDF to JPG (AGENTS.md §5, ADR-0068): the engine's `pdfToImages` task draws every page, or the
 * pages typed, as JPG pictures; each page downloads on its own or all of them as a ZIP.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { absolutePdfjs, type PdfjsPaths } from '@/lib/tool/engine-urls';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import {
  pageBlobs,
  pagesView,
  PDF_TO_JPG_FIELDS,
  planPdfToJpg,
  toPagesOutput,
  type PagesOutput,
  type PdfToJpgProblems,
  type PdfToJpgSettings,
} from '@/lib/tool/pdf-to-jpg';
import type { Runner } from '@/lib/tool/queue-store';
import { NumberField, PagesField } from './controls';
import {
  useEngine,
  usePdfMaxBytes,
  usePlan,
  useToolQueue,
  useToolSettings,
  type PdfLimits,
} from './hooks';
import { QualityField } from './output-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function PdfToJpgWorkspace({
  tool,
  defaults,
  pdfjs,
  limits,
}: {
  readonly tool: string;
  readonly defaults: PdfToJpgSettings;
  /** Site paths of pdf.js's data, which drawing pages needs. */
  readonly pdfjs: PdfjsPaths;
  /** Largest PDF accepted on computers and on phones (Settings → limits). */
  readonly limits: PdfLimits;
}) {
  const maxBytes = usePdfMaxBytes(limits);
  const { values, set } = useToolSettings(PDF_TO_JPG_FIELDS, defaults);
  const { settled, plan, live, ready } = usePlan(values, planPdfToJpg);
  const engine = useEngine();
  const run = useMemo((): Runner<PagesOutput> | null => {
    if (!plan.ok) return null;
    const { job } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await client.run(
        'pdfToImages',
        { file: bytes, job, assets: absolutePdfjs(pdfjs, window.location.href), maxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toPagesOutput(result.value, job.dpi, tool)) : result;
    };
  }, [plan, engine, maxBytes, pdfjs, tool]);
  const key = plan.ok ? settingsKey(PDF_TO_JPG_FIELDS, settled) : null;
  const liveKey = live.ok ? settingsKey(PDF_TO_JPG_FIELDS, values) : null;
  const { store, items } = useToolQueue(pageBlobs, key, run);

  return (
    <ToolWorkspace
      tool={tool}
      input="pdf"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={pagesView}
      engine={engine}
      task="pdfToImages"
      ready={ready}
      liveKey={liveKey}
      settings={
        <PdfToJpgSettingsPanel values={values} set={set} problems={visibleProblems(plan, live)} />
      }
    />
  );
}

function PdfToJpgSettingsPanel({
  values,
  set,
  problems,
}: {
  readonly values: PdfToJpgSettings;
  readonly set: <K extends keyof PdfToJpgSettings>(name: K, value: PdfToJpgSettings[K]) => void;
  readonly problems: PdfToJpgProblems;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  return (
    <>
      <PagesField
        id={`${id}-pages`}
        label={copy.pages}
        value={values.pages}
        onChange={(value) => {
          set('pages', value);
        }}
        problem={problems.pages}
        hint={copy.pagesHint}
        optional
      />
      <NumberField
        id={`${id}-dpi`}
        label={copy.renderDpi}
        value={values.dpi}
        onChange={(value) => {
          set('dpi', value);
        }}
        problem={problems.dpi}
        hint={copy.renderDpiHint}
      />
      <QualityField
        id={`${id}-quality`}
        format="jpeg"
        value={values.quality}
        onChange={(value) => {
          set('quality', value);
        }}
        problem={problems.quality}
      />
    </>
  );
}
