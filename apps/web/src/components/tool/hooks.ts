'use client';

/**
 * State of a tool workspace (ADR-0064): settings mirrored in the address, a debounced copy for
 * processing, the queue store and the engine client, which is imported on first use.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { localDayKey, type DayKey } from '@formtools/shared/dates';
import type { EngineClient } from '@formtools/tool-engine/worker/client';
import type { TaskName } from '@formtools/tool-engine/worker/protocol';
import {
  readFieldQuery,
  SETTINGS_DEBOUNCE_MS,
  writeFieldQuery,
  type FieldSpecs,
  type FieldValues,
} from '@/lib/tool/fields';
import {
  CombineStore,
  EMPTY_COMBINE_STATE,
  type CombineRunner,
  type CombineState,
} from '@/lib/tool/combine-store';
import {
  followsPreset,
  PRESET_PARAM,
  type PresetChoice,
  type PresetChoiceSpec,
} from '@/lib/tool/preset-choices';
import type { QueueItem } from '@/lib/tool/queue';
import { QueueStore, type BlobsOf, type Runner } from '@/lib/tool/queue-store';
import { useHydrated } from '../use-hydrated';

const subscribeNever = () => () => undefined;
const browserSearch = () => window.location.search;
const serverSearch = () => '';
const browserToday = () => localDayKey();
const serverToday = () => '';

/**
 * The device's calendar day once the page runs, and empty in the static page, which is the
 * same for every day it is served. A page left open past midnight reads the new day at its next
 * render.
 */
export function useToday(): DayKey {
  return useSyncExternalStore(subscribeNever, browserToday, serverToday);
}

/** The exam, passport and visa specs a tool's picker offers, and the fields each one sets. */
export interface PresetSettings<V> {
  readonly choices: readonly PresetChoice[];
  /** Pass a stable function. */
  readonly settingsOf: (spec: PresetChoiceSpec) => Partial<V>;
}

export interface PresetPicking {
  readonly choices: readonly PresetChoice[];
  /** The chosen preset while every field it set still has its value (ADR-0071). */
  readonly selected: PresetChoice | null;
  readonly choose: (choice: PresetChoice) => void;
}

const NO_CHOICES: readonly PresetChoice[] = [];

/**
 * Settings that start from the page's defaults, take what the address says once the page has
 * hydrated, keep what people type, and write the usable values back to the address. A preset in
 * the address (`preset=`) sets its fields first, so its link opens the tool set up; fields in the
 * address come after it. With `mirror` off (a tool embedded in a page that holds several), the
 * address is neither read nor written.
 */
export function useToolSettings<F extends FieldSpecs>(
  specs: F,
  defaults: FieldValues<F>,
  options: {
    readonly mirror?: boolean;
    readonly presets?: PresetSettings<FieldValues<F>>;
  } = {},
): {
  readonly values: FieldValues<F>;
  readonly set: <K extends keyof F>(name: K, value: FieldValues<F>[K]) => void;
  readonly presets: PresetPicking;
} {
  const { mirror = true } = options;
  const choices = options.presets?.choices ?? NO_CHOICES;
  const settingsOf = options.presets?.settingsOf;
  const hydrated = useHydrated();
  const address = useSyncExternalStore(subscribeNever, browserSearch, serverSearch);
  const search = mirror ? address : '';
  const [edits, setEdits] = useState<Partial<FieldValues<F>>>({});
  // The key chosen in the picker, which replaces the address's once people choose.
  const [chosen, setChosen] = useState<string | null>(null);
  const query = useMemo(() => new URLSearchParams(search), [search]);
  const linked = useMemo(
    () => choices.find((choice) => choice.key === query.get(PRESET_PARAM)) ?? null,
    [choices, query],
  );
  const base = useMemo(
    () =>
      readFieldQuery(
        specs,
        query,
        linked === null || settingsOf === undefined
          ? defaults
          : { ...defaults, ...settingsOf(linked.spec) },
      ),
    [specs, query, defaults, linked, settingsOf],
  );
  const values = useMemo((): FieldValues<F> => ({ ...base, ...edits }), [base, edits]);
  const selected = useMemo(() => {
    const key = chosen ?? linked?.key;
    const choice = choices.find((candidate) => candidate.key === key);
    if (choice === undefined || settingsOf === undefined) return null;
    return followsPreset(values, settingsOf(choice.spec)) ? choice : null;
  }, [chosen, linked, choices, settingsOf, values]);

  useEffect(() => {
    const { pathname, search: current, hash } = window.location;
    // In a client-side navigation Next.js renders the new page before it writes the new address
    // (an insertion effect at commit), so `search` may still hold the previous page's query.
    // useSyncExternalStore renders again with the new address; only that render may write it,
    // or the previous page's settings would replace those of the link that was followed.
    if (!mirror || !hydrated || search !== current) return;
    const next = writeFieldQuery(specs, values, defaults, new URLSearchParams(current));
    if (selected === null) next.delete(PRESET_PARAM);
    else next.set(PRESET_PARAM, selected.key);
    const written = next.toString() === '' ? '' : `?${next.toString()}`;
    if (written !== current) window.history.replaceState(null, '', `${pathname}${written}${hash}`);
  }, [mirror, hydrated, search, specs, values, defaults, selected]);

  const set = useCallback(<K extends keyof F>(name: K, value: FieldValues<F>[K]): void => {
    setEdits((previous) => ({ ...previous, [name]: value }));
  }, []);
  const choose = useCallback(
    (choice: PresetChoice): void => {
      if (settingsOf === undefined) return;
      setEdits((previous) => ({ ...previous, ...settingsOf(choice.spec) }));
      setChosen(choice.key);
    },
    [settingsOf],
  );
  const presets = useMemo(
    (): PresetPicking => ({ choices, selected, choose }),
    [choices, selected, choose],
  );
  return { values, set, presets };
}

/**
 * The settings once typing pauses, which the files are processed with, and the plan
 * `makePlan` makes of them (pass a stable function). `live` is the plan of the settings as
 * typed: the fields show problems with `visibleProblems(plan, live)`, and the workspace is
 * `ready` unless both plans have a problem (ADR-0066).
 */
export function usePlan<V, P extends { readonly ok: boolean }>(
  values: V,
  makePlan: (values: V) => P,
): { readonly settled: V; readonly plan: P; readonly live: P; readonly ready: boolean } {
  const settled = useDebounced(values, SETTINGS_DEBOUNCE_MS);
  const plan = useMemo(() => makePlan(settled), [makePlan, settled]);
  const live = useMemo(() => makePlan(values), [makePlan, values]);
  return { settled, plan, live, ready: plan.ok || live.ok };
}

/** `value` once it has stopped changing for `delayMs`. */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettled(value);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);
  return settled;
}

const NO_ITEMS: readonly never[] = [];
const serverItems = () => NO_ITEMS;

interface ToolQueue<O> {
  readonly store: QueueStore<O>;
  readonly items: readonly QueueItem<O>[];
}

/** The queue of a tool page, processing with `run` whenever the settings `key` is set. */
export function useToolQueue<O>(
  blobsOf: BlobsOf<O>,
  key: string | null,
  run: Runner<O> | null,
): ToolQueue<O> {
  const queue = useQueueStore(blobsOf);
  useQueueRunner(queue.store, key, run);
  return queue;
}

/**
 * The queue alone, for a tool whose settings depend on the files in it (the crop tool's box):
 * it hands its runner to useQueueRunner once it has read the items.
 */
export function useQueueStore<O>(blobsOf: BlobsOf<O>): ToolQueue<O> {
  const [store] = useState(() => new QueueStore<O>(blobsOf));
  const items = useSyncExternalStore(store.subscribe, store.getSnapshot, serverItems);
  useEffect(
    () => () => {
      store.stop();
    },
    [store],
  );
  return { store, items };
}

/** Processes the queue with `run` whenever the settings `key` is set. */
export function useQueueRunner<O>(
  store: QueueStore<O>,
  key: string | null,
  run: Runner<O> | null,
): void {
  useEffect(() => {
    store.configure(key, run);
  }, [store, key, run]);
}

interface ToolCombine<O> {
  readonly store: CombineStore<O>;
  readonly state: CombineState<O>;
}

const serverCombineState = () => EMPTY_COMBINE_STATE;

/**
 * The files and the one result of a tool that makes one file from several (ADR-0068), made with
 * `run` whenever the settings `settingsKey` are set.
 */
export function useToolCombine<O>(
  blobsOf: BlobsOf<O>,
  minFiles: number,
  settingsKey: string | null,
  run: CombineRunner<O> | null,
): ToolCombine<O> {
  const [store] = useState(() => new CombineStore<O>(blobsOf, minFiles));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, serverCombineState);
  useEffect(
    () => () => {
      store.stop();
    },
    [store],
  );
  useEffect(() => {
    store.configure(settingsKey, run);
  }, [store, settingsKey, run]);
  return { store, state };
}

/** Phones and tablets: no hover, and a finger for a pointer. */
const TOUCH_QUERY = '(hover: none) and (pointer: coarse)';

function subscribeTouch(onChange: () => void): () => void {
  const query = window.matchMedia(TOUCH_QUERY);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}

const browserTouch = () => window.matchMedia(TOUCH_QUERY).matches;
const serverTouch = () => true;

export interface PdfLimits {
  readonly desktop: number;
  readonly mobile: number;
}

/**
 * The largest PDF this device takes (AGENTS.md §7: less on phones, which have less memory; both
 * from Settings). The static page states the phone limit, which most people see, and a computer
 * raises it once the page runs.
 */
export function usePdfMaxBytes(limits: PdfLimits): number {
  const touch = useSyncExternalStore(subscribeTouch, browserTouch, serverTouch);
  return touch ? limits.mobile : limits.desktop;
}

/**
 * The engine client, imported and started on first use and disposed with the page. A failed
 * import is not kept, so the next attempt loads the code again.
 */
export class EngineHandle {
  #client: Promise<EngineClient> | null = null;
  readonly #prepared = new Set<TaskName>();

  get(): Promise<EngineClient> {
    this.#client ??= import('@formtools/tool-engine/worker/client').then(
      ({ createEngineClient }) => createEngineClient(),
      (error: unknown) => {
        this.#client = null;
        throw error;
      },
    );
    return this.#client;
  }

  /** Loads a task's code once, ahead of the first file (a pointer or focus reached the tool). */
  prepare(name: TaskName): void {
    if (this.#prepared.has(name)) return;
    this.#prepared.add(name);
    void this.get().then(
      (client) => client.prepare(name),
      () => {
        // Loading failed (offline): the first task loads the code again and reports a failure.
        this.#prepared.delete(name);
      },
    );
  }

  dispose(): void {
    const pending = this.#client;
    this.#client = null;
    this.#prepared.clear();
    void pending?.then(
      (client) => {
        client.dispose();
      },
      () => undefined,
    );
  }
}

export function useEngine(): EngineHandle {
  const [handle] = useState(() => new EngineHandle());
  useEffect(
    () => () => {
      handle.dispose();
    },
    [handle],
  );
  return handle;
}
