'use client';

/**
 * JPG to PDF and Merge PDF (AGENTS.md §5, ADR-0068): one PDF from the files people add, in their
 * order, made by the engine's `imagesToPdf` and `pdfMerge` tasks whenever the files, their order
 * or the settings change.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { PDF_LIMITS } from '@formtools/shared/constants';
import { PDF_PAGE_SIZES } from '@formtools/shared/tools';
import { maxBytesForKb } from '@formtools/shared/units';
import { combineKey, type CombineRunner } from '@/lib/tool/combine-store';
import { settingsKey, visibleProblems, readNumberField } from '@/lib/tool/fields';
import {
  JPG_TO_PDF_FIELDS,
  MERGE_SETTINGS_KEY,
  planJpgToPdf,
  type JpgToPdfProblems,
  type JpgToPdfSettings,
} from '@/lib/tool/jpg-to-pdf';
import { pdfBlobs, pdfView, toPdfOutput, type PdfOutput } from '@/lib/tool/pdf-output';
import { CombineWorkspace } from './combine-shell';
import { ChoiceField, NumberField } from './controls';
import {
  useEngine,
  usePdfMaxBytes,
  usePlan,
  useToolCombine,
  useToolSettings,
  type PdfLimits,
} from './hooks';
import { useWorkspaceText } from './workspace-text';

/** The files' contents, read for a task that moves them to the worker. */
function readAll(files: readonly File[]): Promise<Uint8Array[]> {
  return Promise.all(files.map(async (file) => new Uint8Array(await file.arrayBuffer())));
}

export function JpgToPdfWorkspace({
  tool,
  defaults,
  limits,
  imageMaxBytes,
}: {
  readonly tool: string;
  readonly defaults: JpgToPdfSettings;
  /** Largest PDF made, and the photos together, on computers and on phones. */
  readonly limits: PdfLimits;
  /** Largest photo accepted (Settings → limits). */
  readonly imageMaxBytes: number;
}) {
  const maxBytes = usePdfMaxBytes(limits);
  const { values, set } = useToolSettings(JPG_TO_PDF_FIELDS, defaults);
  const { settled, plan, live, ready } = usePlan(values, planJpgToPdf);
  const engine = useEngine();
  const run = useMemo((): CombineRunner<PdfOutput> | null => {
    if (!plan.ok) return null;
    const { job } = plan;
    return async (files, { signal, onProgress }) => {
      const client = await engine.get();
      const result = await client.run(
        'imagesToPdf',
        { files: await readAll(files), job, maxBytes, imageMaxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toPdfOutput(result.value, tool)) : result;
    };
  }, [plan, engine, maxBytes, imageMaxBytes, tool]);
  const key = plan.ok ? settingsKey(JPG_TO_PDF_FIELDS, settled) : null;
  const { store, state } = useToolCombine(pdfBlobs, 1, key, run);
  const liveKey = live.ok ? combineKey(settingsKey(JPG_TO_PDF_FIELDS, values), state.files) : null;

  return (
    <CombineWorkspace
      input="images"
      maxBytes={imageMaxBytes}
      store={store}
      state={state}
      view={pdfView}
      engine={engine}
      task="imagesToPdf"
      minFiles={1}
      ready={ready}
      liveKey={liveKey}
      needMore={null}
      settings={
        <JpgToPdfSettingsPanel values={values} set={set} problems={visibleProblems(plan, live)} />
      }
    />
  );
}

function JpgToPdfSettingsPanel({
  values,
  set,
  problems,
}: {
  readonly values: JpgToPdfSettings;
  readonly set: <K extends keyof JpgToPdfSettings>(name: K, value: JpgToPdfSettings[K]) => void;
  readonly problems: JpgToPdfProblems;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.settings;
  const id = useId();
  // The bytes hint follows the field as typed (ADR-0066).
  const maxKb = readNumberField(JPG_TO_PDF_FIELDS.maxKb, values.maxKb);
  const bytesHint =
    maxKb.ok && maxKb.value !== null
      ? text.format(copy.bytesMax, { max: text.number(maxBytesForKb(maxKb.value)) })
      : undefined;
  return (
    <>
      <ChoiceField
        name={`${id}-page`}
        legend={copy.pageSize}
        value={values.pageSize}
        options={PDF_PAGE_SIZES.map((size) => ({ value: size, label: copy.pageSizes[size] }))}
        onChange={(size) => {
          set('pageSize', size);
        }}
        wrap
      />
      <NumberField
        id={`${id}-margin`}
        label={copy.margin}
        value={values.marginMm}
        onChange={(value) => {
          set('marginMm', value);
        }}
        problem={problems.marginMm}
        hint={text.format(copy.marginHint, { max: text.number(PDF_LIMITS.maxMarginMm) })}
      />
      <NumberField
        id={`${id}-max`}
        label={copy.maxKb}
        value={values.maxKb}
        onChange={(value) => {
          set('maxKb', value);
        }}
        problem={problems.maxKb}
        optional
        {...(bytesHint === undefined ? {} : { hint: bytesHint })}
      />
    </>
  );
}

export function MergePdfWorkspace({
  tool,
  limits,
}: {
  readonly tool: string;
  /** Largest PDF accepted, and the PDFs together, on computers and on phones. */
  readonly limits: PdfLimits;
}) {
  const text = useWorkspaceText();
  const maxBytes = usePdfMaxBytes(limits);
  const engine = useEngine();
  const run = useMemo(
    (): CombineRunner<PdfOutput> =>
      async (files, { signal, onProgress }) => {
        const client = await engine.get();
        const result = await client.run(
          'pdfMerge',
          { files: await readAll(files), maxBytes },
          { signal, onProgress },
        );
        return result.ok ? ok(toPdfOutput(result.value, tool)) : result;
      },
    [engine, maxBytes, tool],
  );
  const { store, state } = useToolCombine(pdfBlobs, 2, MERGE_SETTINGS_KEY, run);

  return (
    <CombineWorkspace
      input="pdfs"
      maxBytes={maxBytes}
      store={store}
      state={state}
      view={pdfView}
      engine={engine}
      task="pdfMerge"
      minFiles={2}
      ready
      liveKey={combineKey(MERGE_SETTINGS_KEY, state.files)}
      needMore={text.messages.combine.mergeNeedsMore}
      settings={null}
    />
  );
}
