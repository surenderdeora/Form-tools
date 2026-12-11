'use client';

/**
 * Passport photo maker (AGENTS.md §5, ADR-0072): the passport or visa people choose decides the
 * photo. Its shape is the crop box's, which people place over their head and shoulders, and the
 * engine's `image` task cuts the box out at the preset's pixels, byte range, format and DPI. As
 * in the crop tool, the queue waits until the browser shows a new photo and its box is drawn;
 * after that, the photo is made again once dragging or typing pauses.
 */
import { BadgeCheck } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { ok } from '@formtools/shared/result';
import { cropJob, reshapedView, startView } from '@/lib/tool/crop';
import { SETTINGS_DEBOUNCE_MS } from '@/lib/tool/fields';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from '@/lib/tool/image-output';
import {
  PASSPORT_FIELDS,
  PASSPORT_SETTINGS,
  passportFromPreset,
  passportKey,
  passportRatio,
  planPassport,
  type PassportCrop,
  type PassportDefaults,
} from '@/lib/tool/passport';
import type { PresetChoice } from '@/lib/tool/preset-choices';
import type { Runner } from '@/lib/tool/queue-store';
import { CropEditor } from './crop-editor';
import { useDebounced, useEngine, useQueueRunner, useQueueStore, useToolSettings } from './hooks';
import { PresetPicker } from './preset-picker';
import { ToolWorkspace } from './workspace-shell';
import { useWorkspaceText } from './workspace-text';

/** A photo's crop and the shape of box it was made for. */
interface ShapedCrop extends PassportCrop {
  readonly ratio: number | null;
}

export function PassportWorkspace({
  tool,
  defaults,
  maxBytes,
  choices,
  fixed = null,
}: {
  readonly tool: string;
  readonly defaults: PassportDefaults;
  /** Largest file accepted (Settings → limits). */
  readonly maxBytes: number;
  /** Published passport and visa photo specs (ADR-0071), for the picker. */
  readonly choices: readonly PresetChoice[];
  /**
   * The spec of the page the tool is embedded in (a passport's page holds its other files too):
   * no picker, and nothing in the address, which belongs to that page.
   */
  readonly fixed?: PresetChoice | null;
}) {
  const text = useWorkspaceText();
  const id = useId();
  const embedded = fixed !== null;
  const { presets } = useToolSettings(PASSPORT_FIELDS, PASSPORT_SETTINGS, {
    mirror: !embedded,
    presets: { choices, settingsOf: passportFromPreset },
  });
  const choice = fixed ?? presets.selected;
  const plan = useMemo(() => planPassport(choice?.spec ?? null, defaults), [choice, defaults]);
  const ratio = passportRatio(plan);
  const engine = useEngine();
  const { store, items } = useQueueStore(imageBlobs);
  const [crop, setCrop] = useState<ShapedCrop | null>(null);
  const [first] = items;
  // Only the crop of the photo in the queue counts, and a box drawn for another preset's shape
  // becomes the largest box of this one.
  const current = useMemo((): ShapedCrop | null => {
    if (first === undefined || crop?.file !== first.file) return null;
    if (crop.view === null || crop.ratio === ratio) return crop;
    return { ...crop, view: reshapedView(crop.view, ratio), ratio };
  }, [first, crop, ratio]);
  const settledCrop = useDebounced(current, SETTINGS_DEBOUNCE_MS);
  // A new photo or a new shape starts at once; moving the box applies once it pauses.
  const target =
    settledCrop !== null &&
    settledCrop.file === current?.file &&
    settledCrop.ratio === current.ratio
      ? settledCrop
      : current;

  const run = useMemo((): Runner<ImageOutput> | null => {
    if (!plan.ok || target === null) return null;
    const { job } = plan;
    const { file: cropped, view } = target;
    return async (file, { signal, onProgress }) => {
      const client = await engine.get();
      const bytes = new Uint8Array(await file.arrayBuffer());
      // The box and the turns belong to their own photo: any other is used whole.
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
  useQueueRunner(store, passportKey(choice, plan, target), run);

  return (
    <ToolWorkspace
      embedded={embedded}
      tool={tool}
      input="image"
      batch={false}
      maxBytes={maxBytes}
      store={store}
      items={items}
      view={imageView}
      engine={engine}
      task="image"
      ready={plan.ok}
      liveKey={passportKey(choice, plan, current)}
      editor={
        // Without a picture the browser can show, there is nothing to draw the box on; the
        // engine then says what is wrong with the file.
        first === undefined || current?.view === null ? null : (
          <CropEditor
            key={first.id}
            file={first.file}
            view={current?.view ?? null}
            ratio={ratio}
            shape={null}
            output={plan.ok ? plan.size : null}
            onView={(view) => {
              setCrop({ file: first.file, view, ratio });
            }}
            onShown={(upright) => {
              setCrop({
                file: first.file,
                view: upright === null ? null : startView(upright, ratio),
                ratio,
              });
            }}
          />
        )
      }
      settings={
        fixed === null ? (
          <PresetPicker
            id={`${id}-preset`}
            kind="passport"
            picking={presets}
            // Asked for only once a photo waits for it, so an empty page greets nobody with an
            // error (ADR-0066).
            problem={
              choice === null && items.length > 0 ? text.messages.presets.passportRequired : null
            }
          />
        ) : (
          <p className="flex items-start gap-1.5 text-sm text-fg-muted">
            <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            {text.format(text.messages.presets.chosen, { date: fixed.verified })}
          </p>
        )
      }
    />
  );
}
