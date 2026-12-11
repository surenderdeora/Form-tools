'use client';

/**
 * Compress PDF (AGENTS.md §5, §7, ADR-0068): the engine's `pdfLossless` task, or its
 * `pdfCompress` task under a size limit, which saves the pages as pictures only when nothing
 * else gets the PDF there.
 */
import { useId, useMemo } from 'react';
import { ok } from '@formtools/shared/result';
import { PDF_COMPRESS_MODES } from '@formtools/shared/tools';
import {
  COMPRESS_PDF_FIELDS,
  compressPdfFromPreset,
  planCompressPdf,
  type CompressPdfProblems,
  type CompressPdfSettings,
} from '@/lib/tool/compress-pdf';
import { absolutePdfjs, type PdfjsPaths } from '@/lib/tool/engine-urls';
import { settingsKey, visibleProblems } from '@/lib/tool/fields';
import { pdfBlobs, pdfView, toPdfOutput, type PdfOutput } from '@/lib/tool/pdf-output';
import type { PresetChoice } from '@/lib/tool/preset-choices';
import type { Runner } from '@/lib/tool/queue-store';
import { ChoiceField } from './controls';
import {
  useEngine,
  usePdfMaxBytes,
  usePlan,
  useToolQueue,
  useToolSettings,
  type PdfLimits,
  type PresetPicking,
} from './hooks';
import { PresetPicker } from './preset-picker';
import { FileSizeFields } from './size-fields';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

export function CompressPdfWorkspace({
  tool,
  defaults,
  pdfjs,
  limits,
  choices,
  embedded = false,
}: {
  readonly tool: string;
  readonly defaults: CompressPdfSettings;
  /** Site paths of pdf.js's data, which drawing pages as pictures needs. */
  readonly pdfjs: PdfjsPaths;
  /** Largest PDF accepted on computers and on phones (Settings → limits). */
  readonly limits: PdfLimits;
  /** Published exam, passport and visa specs the tool can make (ADR-0071). */
  readonly choices: readonly PresetChoice[];
  /**
   * One of several tools on a page (an exam's page, ADR-0071), set up by its defaults: its
   * settings stay out of the address, which belongs to the page.
   */
  readonly embedded?: boolean;
}) {
  const maxBytes = usePdfMaxBytes(limits);
  const { values, set, presets } = useToolSettings(COMPRESS_PDF_FIELDS, defaults, {
    mirror: !embedded,
    presets: { choices, settingsOf: compressPdfFromPreset },
  });
  const { settled, plan, live, ready } = usePlan(values, planCompressPdf);
  const engine = useEngine();
  const run = useMemo((): Runner<PdfOutput> | null => {
    if (!plan.ok) return null;
    const { job } = plan;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result =
        job.kind === 'lossless'
          ? await client.run(
              'pdfLossless',
              { file: bytes, job: { range: null }, maxBytes },
              { signal, onProgress },
            )
          : await client.run(
              'pdfCompress',
              {
                file: bytes,
                job: { range: job.range },
                assets: absolutePdfjs(pdfjs, window.location.href),
                maxBytes,
              },
              { signal, onProgress },
            );
      return result.ok ? ok(toPdfOutput(result.value, tool)) : result;
    };
  }, [plan, engine, maxBytes, pdfjs, tool]);
  const key = plan.ok ? settingsKey(COMPRESS_PDF_FIELDS, settled) : null;
  const liveKey = live.ok ? settingsKey(COMPRESS_PDF_FIELDS, values) : null;
  const { store, items } = useToolQueue(pdfBlobs, key, run);

  return (
    <ToolWorkspace
      embedded={embedded}
      tool={tool}
      input="pdf"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={pdfView}
      engine={engine}
      task={values.mode === 'lossless' ? 'pdfLossless' : 'pdfCompress'}
      ready={ready}
      liveKey={liveKey}
      settings={
        <CompressPdfSettingsPanel
          values={values}
          set={set}
          problems={visibleProblems(plan, live)}
          presets={presets}
        />
      }
    />
  );
}

function CompressPdfSettingsPanel({
  values,
  set,
  problems,
  presets,
}: {
  readonly values: CompressPdfSettings;
  readonly set: <K extends keyof CompressPdfSettings>(
    name: K,
    value: CompressPdfSettings[K],
  ) => void;
  readonly problems: CompressPdfProblems;
  readonly presets: PresetPicking;
}) {
  const copy = useWorkspaceText().messages.settings;
  const id = useId();
  return (
    <>
      {presets.choices.length === 0 ? null : <PresetPicker id={`${id}-preset`} picking={presets} />}
      <ChoiceField
        name={`${id}-mode`}
        legend={copy.compressMode}
        value={values.mode}
        options={PDF_COMPRESS_MODES.map((mode) => ({
          value: mode,
          label: copy.compressModes[mode],
        }))}
        onChange={(mode) => {
          set('mode', mode);
        }}
        wrap
      />
      {values.mode === 'target' ? (
        <>
          <FileSizeFields id={id} values={values} set={set} problems={problems} minOptional />
          <p className="text-sm text-fg-muted">{copy.targetHint}</p>
        </>
      ) : (
        <p className="text-sm text-fg-muted">{copy.losslessHint}</p>
      )}
    </>
  );
}
