'use client';

/**
 * Crop image (AGENTS.md §5, ADR-0067): the photo with its crop box, the format and quality of
 * the file, and the engine's `image` task, which turns the photo as chosen and cuts the box out.
 * The box belongs to one photo, so the queue waits until the browser has shown a new photo and
 * the box is drawn on it; after that, the photo is processed again once dragging or typing
 * pauses.
 */
import { useId, useMemo, useState } from 'react';
import { ok } from '@formtools/shared/result';
import {
  aspectRatio,
  CROP_FIELDS,
  cropJob,
  cropKey,
  planCrop,
  startView,
  type CropPlan,
  type CropProblems,
  type CropSettings,
  type CropView,
} from '@/lib/tool/crop';
import { SETTINGS_DEBOUNCE_MS, settingsKey, visibleProblems } from '@/lib/tool/fields';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import type { Runner } from '@/lib/tool/queue-store';
import { CropEditor } from './crop-editor';
import {
  useDebounced,
  useEngine,
  usePlan,
  useQueueRunner,
  useQueueStore,
  useToolSettings,
} from './hooks';
import { FormatField, QualityField } from './output-fields';
import { ToolWorkspace } from './workspace-shell';

/** The crop of one photo; `view` is null when the browser cannot show the photo. */
interface PhotoCrop {
  readonly file: File;
  readonly view: CropView | null;
}

/** The queue's key for these settings and this crop; null while either cannot be used yet. */
function photoKey(plan: CropPlan, values: CropSettings, crop: PhotoCrop | null): string | null {
  if (!plan.ok || crop === null) return null;
  const part = settingsKey(CROP_FIELDS, values);
  return crop.view === null ? `${part}&whole` : cropKey(part, crop.view);
}

export function CropWorkspace({
  tool,
  defaults,
  maxBytes,
}: {
  readonly tool: string;
  readonly defaults: CropSettings;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
}) {
  const { values, set } = useToolSettings(CROP_FIELDS, defaults);
  const { settled, plan, live, ready } = usePlan(values, planCrop);
  const engine = useEngine();
  const { store, items } = useQueueStore(imageBlobs);
  const [crop, setCrop] = useState<PhotoCrop | null>(null);
  const [first] = items;
  // Only the crop of the photo in the queue counts: a new photo waits for its own box.
  const current = first !== undefined && crop?.file === first.file ? crop : null;
  const settledCrop = useDebounced(current, SETTINGS_DEBOUNCE_MS);
  // A new photo starts at once; changes to its box apply once dragging or typing pauses.
  const target = settledCrop !== null && settledCrop.file === current?.file ? settledCrop : current;

  const run = useMemo((): Runner<ImageOutput> | null => {
    if (!plan.ok || target === null) return null;
    const { job } = plan;
    const { file: cropped, view } = target;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      // The box and the turns belong to their own photo: any other is kept whole.
      const own = view !== null && file === cropped;
      const result = await client.run(
        'image',
        own
          ? { file: bytes, job: cropJob(job, view), maxBytes, turn: view.turn }
          : { file: bytes, job, maxBytes },
        { signal, onProgress },
      );
      return result.ok ? ok(toImageOutput(result.value, tool)) : result;
    };
  }, [plan, target, engine, maxBytes, tool]);
  useQueueRunner(store, photoKey(plan, settled, target), run);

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
      task="image"
      ready={ready}
      liveKey={photoKey(live, values, current)}
      editor={
        // Without a picture the browser can show, there is nothing to draw the box on; the
        // engine then says what is wrong with the file.
        first === undefined || current?.view === null ? null : (
          <CropEditor
            key={first.id}
            file={first.file}
            view={current?.view ?? null}
            ratio={aspectRatio(values.aspect)}
            shape={{
              value: values.aspect,
              onChange: (aspect) => {
                set('aspect', aspect);
              },
            }}
            onView={(view) => {
              setCrop({ file: first.file, view });
            }}
            onShown={(upright) => {
              setCrop({
                file: first.file,
                view: upright === null ? null : startView(upright, aspectRatio(values.aspect)),
              });
            }}
          />
        )
      }
      settings={
        <CropSettingsPanel values={values} set={set} problems={visibleProblems(plan, live)} />
      }
    />
  );
}

function CropSettingsPanel({
  values,
  set,
  problems,
}: {
  readonly values: CropSettings;
  readonly set: <K extends keyof CropSettings>(name: K, value: CropSettings[K]) => void;
  readonly problems: CropProblems;
}) {
  const id = useId();

  return (
    <>
      <FormatField
        name={`${id}-format`}
        value={values.format}
        onChange={(value) => {
          set('format', value);
        }}
      />
      <QualityField
        id={`${id}-quality`}
        format={values.format}
        value={values.quality}
        onChange={(value) => {
          set('quality', value);
        }}
        problem={problems.quality}
      />
    </>
  );
}
