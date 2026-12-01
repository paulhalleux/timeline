import { batch as batchAtoms, createAtom } from "@tanstack/store";

import { numericTime } from "../time/adapters.ts";
import { createCleanups } from "./cleanups.ts";
import {
  type Content,
  type ContentChange,
  createContent,
  EMPTY_CONTENT,
  NO_ITEMS,
} from "./content.ts";
import { contributeOptions, type UntypedOptions } from "./contributions.ts";
import { createDefinitionRegistry } from "./definition-registry.ts";
import { createDerived } from "./derived.ts";
import { type Diagnostic, MUTATION_CODES } from "./diagnostics.ts";
import { createDraft, type DraftHandle, type TimelineDraft } from "./draft.ts";
import { TimelineDefinitionError, TimelineMutationError, TimelineUsageError } from "./errors.ts";
import { collectStateRules, getChangeHandlerName, type UntypedState } from "./feature-state.ts";
import type { FeatureApi, TimelineFeatureMap } from "./feature-types.ts";
import { type AnyTimelineFeature, collectDefaultOptions, resolveFeatures } from "./features.ts";
import type { TimelineItem, TimelineTrack } from "./records.ts";
import type { TimeAdapter } from "./time-adapter.ts";
import type {
  ContentReader,
  OptionsUpdater,
  Timeline,
  TimelineCore,
  TimelineCoreOptions,
  TimelineOptions,
} from "./timeline-types.ts";
import type {
  ContentUpdate,
  MutationResult,
  RecordsUpdate,
  UpdateOptions,
  UpdateRefusal,
} from "./updates.ts";
import { functionalUpdate, isSameList, isSameShallow } from "./utils.ts";

/** Options of a timeline whose features are not known. */
type UntypedTimelineOptions = TimelineCoreOptions & {
  readonly features: TimelineFeatureMap;
  readonly trackTypes?: Readonly<Record<string, object | undefined>> | undefined;
  readonly itemTypes?: Readonly<Record<string, object | undefined>> | undefined;
  readonly initialState?: object | undefined;
  readonly state?: object | undefined;
};

/** A timeline whose features are not known, as it is implemented. */
type UntypedTimeline = Omit<
  TimelineCore<TimelineTrack, TimelineItem, UntypedState, UntypedOptions>,
  "setOptions" | "~records"
> & {
  setOptions(updater: OptionsUpdater<TimelineCoreOptions>): void;
};

/** Everything a timeline holds. Each part is replaced, never mutated. */
interface Snapshot {
  /** Options as the application gave them, with the features' defaults. */
  readonly given: UntypedTimelineOptions;
  /** Options with the features' contributions. */
  readonly options: UntypedOptions;
  readonly content: Content;
  /** State, with what the application owns in its place. */
  readonly state: UntypedState;
}

/** A change in progress. */
interface RunningChange {
  /** What to go back to when it fails. */
  readonly before: Snapshot;
  /** Values of state to tell the application, by key. */
  readonly reports: Map<string, unknown>;
  /** Updates to tell the application. */
  readonly updates: Pick<ContentUpdate, "changes" | "label" | "origin" | "mergeKey">[];
  readonly refusals: UpdateRefusal[];
  /** What was proposed so far of records the application holds. */
  proposal: Content | undefined;
}

/** Name of the option called with updates of the records. */
const CONTENT_HANDLER = "onContentChange";

/** What a timeline is created with, read once. */
const CREATION_OPTIONS = [
  "features",
  "trackTypes",
  "itemTypes",
  "initialState",
  "contentOwner",
] as const;

/** The values of a timeline that have places of their own. */
const STORED_OPTIONS: ReadonlySet<string> = new Set([
  ...CREATION_OPTIONS,
  "tracks",
  "items",
  "state",
]);

/**
 * Separates the options read one by one from what a timeline keeps in places of its own.
 *
 * @param given - Options of a timeline.
 * @returns The options read one by one.
 */
const getReadableOptions = (given: UntypedTimelineOptions): UntypedOptions => {
  const all: UntypedOptions = { ...given };

  return Object.fromEntries(Object.entries(all).filter(([key]) => !STORED_OPTIONS.has(key)));
};

/**
 * @param state - The state an application gives.
 * @returns What it owns: the keys with a value.
 */
const getOwnedState = (state: object | undefined): UntypedState => {
  const given: UntypedState = { ...state };

  return Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined));
};

/**
 * Adds the members a feature brings to a timeline.
 *
 * @param timeline - The timeline.
 * @param feature - Name of the feature.
 * @param members - The members, by name.
 * @throws TimelineDefinitionError when the timeline already has a member of the same name.
 */
const addMembers = (timeline: object, feature: string, members: object): void => {
  for (const [name, member] of Object.entries(members)) {
    if (name in timeline) {
      throw new TimelineDefinitionError(
        `Feature "${feature}" adds "${name}", which the timeline already has.`,
      );
    }

    Object.defineProperty(timeline, name, { value: member, enumerable: true });
  }
};

/**
 * @param value - An option.
 * @returns Whether it can be called with changes of state.
 */
const isChangeHandler = (value: unknown): value is (value: unknown) => void =>
  typeof value === "function";

// The one host global this module uses, declared here so that the package compiles whatever
// environment types the project importing its source loads.
declare const queueMicrotask: (callback: () => void) => void;

/**
 * Calls a function, and rethrows asynchronously what it throws, so that those after it still run.
 *
 * @param call - The function.
 */
const callIsolated = (call: () => void): void => {
  try {
    call();
  } catch (error) {
    queueMicrotask(() => {
      throw error;
    });
  }
};

/**
 * Reads values one by one.
 *
 * @param source - The values, by key.
 * @returns A function reading one: what reads it is computed again only when that one changes.
 */
const createSlices = (source: () => UntypedState): ((key: string) => unknown) => {
  const slices = new Map<string, () => unknown>();

  return (key) => {
    const slice = slices.get(key) ?? createDerived(() => source()[key]);
    slices.set(key, slice);

    return slice();
  };
};

/**
 * @param value - What a recipe returned.
 * @returns Whether it is a promise, or another thenable.
 */
const isThenable = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  "then" in value &&
  typeof value.then === "function";

/**
 * Makes the updates of a batch one.
 *
 * @param tracks - The tracks they leave.
 * @param items - The items they leave.
 * @param updates - The updates, in order.
 * @returns What they make, described as the last one.
 */
const mergeUpdates = (
  tracks: readonly TimelineTrack[],
  items: readonly TimelineItem[],
  updates: RunningChange["updates"],
): ContentUpdate =>
  Object.freeze({
    ...updates.at(-1),
    tracks,
    items,
    changes: Object.freeze(updates.flatMap(({ changes }) => changes)),
  });

/**
 * Creates a timeline; see {@link createTimeline}.
 *
 * @param initialOptions - Options of the timeline, and of its features.
 * @returns A new timeline.
 */
const createUntypedTimeline = (initialOptions: UntypedTimelineOptions): UntypedTimeline => {
  const features = resolveFeatures(initialOptions.features);
  const rules = collectStateRules(features);
  const registry = createDefinitionRegistry(features, initialOptions);
  const defaultOptions = collectDefaultOptions(features);
  const definitions = { trackTypes: registry.trackTypes, itemTypes: registry.itemTypes };
  const defaultAdapter = numericTime();

  const resolveOptions = (
    given: UntypedTimelineOptions,
    previous?: UntypedOptions,
  ): UntypedOptions =>
    contributeOptions(features, { ...getReadableOptions(given), ...definitions }, previous);

  const createReader = (
    getContent: () => Content,
    getAdapter: () => TimeAdapter,
  ): ContentReader => ({
    getTracks: () => getContent().tracks,
    getTrack: (id) => getContent().tracksById.get(id),
    getItems: () => getContent().items,
    getItem: (id) => getContent().itemsById.get(id),
    getTrackItems: (trackId) => getContent().itemsByTrack.get(trackId) ?? NO_ITEMS,
    getExtent: registry.getExtent,
    getTimeAdapter: getAdapter,
  });

  // What the timeline starts with: the content first, which the state may start from.
  const initial = ((): Snapshot => {
    const given: UntypedTimelineOptions = Object.freeze({ ...defaultOptions, ...initialOptions });
    const options = resolveOptions(given);
    const content = createContent(EMPTY_CONTENT, given.tracks, given.items, registry);
    const owned = getOwnedState(given.state);
    const state = rules.createInitial(
      createReader(
        () => content,
        () => given.timeAdapter ?? defaultAdapter,
      ),
      options,
      { ...given.initialState, ...owned },
    );

    return { given, options, content, state };
  })();

  // The keys of the state the application owns, for as long as the timeline lives.
  const ownedKeys: ReadonlySet<string> = new Set(Object.keys(getOwnedState(initial.given.state)));

  // Derived values. Each slice keeps its identity while unchanged, so what is computed from one is
  // computed again only when that slice changes.
  const snapshotAtom = createAtom(initial);
  const readContent = createDerived(() => snapshotAtom.get().content);
  const readTracks = createDerived(() => readContent().tracks);
  const readTracksById = createDerived(() => readContent().tracksById);
  const readItems = createDerived(() => readContent().items);
  const readItemsById = createDerived(() => readContent().itemsById);
  const readItemsByTrack = createDerived(() => readContent().itemsByTrack);
  const readAdapter = createDerived(() => snapshotAtom.get().given.timeAdapter ?? defaultAdapter);
  const readState = createDerived(() => snapshotAtom.get().state);
  const readOptions = createDerived(() => snapshotAtom.get().options);

  const readStateKey = createSlices(readState);
  const readOption = createSlices(readOptions);

  // Listeners are the timeline's own: those of an atom miss changes once they make one themselves.
  const listeners = new Set<() => void>();
  const updateListeners = new Set<(update: RecordsUpdate) => void>();
  const refusalListeners = new Set<(refusal: UpdateRefusal) => void>();
  const ownsContent = initial.given.contentOwner === "timeline";
  let disposed = false;
  // The change in progress: what to go back to, and what to tell the application once it is made.
  let running: RunningChange | undefined;
  let updating = false;

  const batch = <Result>(change: () => Result): Result => {
    if (disposed) throw new TimelineUsageError("The timeline is disposed.");
    if (running !== undefined) return change();

    const current: RunningChange = {
      before: snapshotAtom.get(),
      reports: new Map(),
      updates: [],
      refusals: [],
      proposal: undefined,
    };
    running = current;

    const outcomes: { readonly value: Result }[] = [];
    batchAtoms(() => {
      try {
        outcomes.push({ value: change() });
      } catch (error) {
        snapshotAtom.set(current.before);
        throw error;
      } finally {
        running = undefined;
      }
    });

    if (snapshotAtom.get() !== current.before) {
      for (const listener of listeners) callIsolated(listener);
    }

    const report = (name: string, value: unknown): void => {
      const handler = snapshotAtom.get().options[name];
      if (isChangeHandler(handler)) handler(value);
    };
    for (const [key, value] of current.reports) report(getChangeHandlerName(key), value);
    if (current.updates.length > 0) {
      const { tracks, items } = current.proposal ?? snapshotAtom.get().content;
      const update = mergeUpdates(tracks, items, current.updates);
      const { tracks: previousTracks, items: previousItems } = current.before.content;
      const made: RecordsUpdate = Object.freeze({
        ...update,
        previous: Object.freeze({ tracks: previousTracks, items: previousItems }),
      });
      for (const listener of updateListeners) callIsolated(() => listener(made));
      report(CONTENT_HANDLER, update);
    }
    for (const refusal of current.refusals) {
      for (const listener of refusalListeners) callIsolated(() => listener(refusal));
    }

    const [outcome] = outcomes;
    if (outcome === undefined) throw new TimelineUsageError("The change was not made.");

    return outcome.value;
  };

  /** Writes the keys of the state the timeline owns, and proposes those the application owns. */
  const writeState = (next: UntypedState): void => {
    const snapshot = snapshotAtom.get();
    const state: Record<string, unknown> = { ...snapshot.state };

    for (const [key, value] of Object.entries(next)) {
      if (Object.is(value, snapshot.state[key])) continue;

      running?.reports.set(key, value);
      if (!ownedKeys.has(key)) state[key] = value;
    }

    if (!isSameShallow(snapshot.state, state)) {
      snapshotAtom.set({ ...snapshot, state: Object.freeze(state) });
    }
  };

  /** Puts other content in place, and what the state holds of it in step. */
  const writeContent = (content: Content, cause: ContentChange["cause"]): void => {
    const snapshot = snapshotAtom.get();
    if (content === snapshot.content) return;

    snapshotAtom.set({ ...snapshot, content });
    const change = Object.freeze({ previous: snapshot.content, current: content, cause });
    writeState(rules.reconcile(snapshotAtom.get().state, change));
  };

  /** Runs a recipe, and the features' checks, on a draft of the records. */
  const prepare = <Result>(
    recipe: (draft: TimelineDraft) => Result,
    { check = true, origin }: UpdateOptions,
  ):
    | { readonly ok: true; readonly value: Result; readonly handle: DraftHandle }
    | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] } => {
    if (updating) throw new TimelineUsageError("An update cannot start inside another update.");

    // Updates of a batch build on each other, even those only proposed.
    const handle = createDraft(running?.proposal ?? snapshotAtom.get().content, {
      ...registry,
      getTimeAdapter: () => readAdapter(),
    });

    updating = true;
    try {
      const value = recipe(handle.draft);
      if (isThenable(value)) throw new TimelineUsageError("An update must be synchronous.");

      const context = { reader: handle.draft, changes: handle.changes, origin };
      const diagnostics =
        check && handle.changes.length > 0
          ? features.flatMap((feature) => feature.checkUpdate?.(context, timeline) ?? [])
          : [];

      return diagnostics.length > 0 ? { ok: false, diagnostics } : { ok: true, value, handle };
    } catch (error) {
      if (error instanceof TimelineMutationError) {
        return { ok: false, diagnostics: error.diagnostics };
      }

      throw error;
    } finally {
      updating = false;
      handle.close();
    }
  };

  const update = <Result>(
    recipe: (draft: TimelineDraft) => Result,
    updateOptions: UpdateOptions = {},
  ): MutationResult<Result> =>
    batch(() => {
      const { label, origin, mergeKey } = updateOptions;
      const described = {
        ...(label === undefined ? {} : { label }),
        ...(origin === undefined ? {} : { origin }),
      };
      const refuseUpdate = (
        diagnostics: readonly Diagnostic[],
      ): { readonly ok: false; readonly diagnostics: readonly Diagnostic[] } => {
        running?.refusals.push({ diagnostics, ...described });

        return { ok: false, diagnostics };
      };

      const prepared = prepare(recipe, updateOptions);
      if (!prepared.ok) return refuseUpdate(prepared.diagnostics);

      const { value, handle } = prepared;
      const { changes } = handle;
      if (changes.length === 0) return { ok: true, value, changes };

      const { options, content } = snapshotAtom.get();
      if (!ownsContent && options[CONTENT_HANDLER] === undefined) {
        return refuseUpdate([
          {
            code: MUTATION_CODES.CONTENT_NOT_OWNED,
            message:
              "The application holds the records, and takes no changes of them: give onContentChange.",
            severity: "error",
          },
        ]);
      }

      const base = running?.proposal ?? content;
      const { tracks, items } = handle.finish();
      const next = createContent(base, tracks, items, registry);
      if (ownsContent) writeContent(next, "update");
      else if (running !== undefined) running.proposal = next;
      running?.updates.push({
        changes,
        ...described,
        ...(mergeKey === undefined ? {} : { mergeKey }),
      });

      return { ok: true, value, changes };
    });

  const applyOptions = (given: UntypedTimelineOptions): void => {
    const previous = snapshotAtom.get();
    // A timeline that owns its records only starts with those it is given.
    const isSameData =
      ownsContent ||
      (given.tracks === previous.given.tracks && given.items === previous.given.items);
    const content = isSameData
      ? previous.content
      : createContent(previous.content, given.tracks, given.items, registry);
    const owned = getOwnedState(given.state);

    const changed = [...new Set([...Object.keys(owned), ...ownedKeys])].find(
      (key) => ownedKeys.has(key) !== key in owned,
    );
    if (changed !== undefined) {
      throw new TimelineUsageError(
        `State "${changed}" must be the application's from the creation of the timeline on, or never. Give null for an empty value.`,
      );
    }

    const state: Record<string, unknown> = { ...previous.state };
    for (const [key, value] of Object.entries(owned)) {
      rules.check(key, value);
      if (!rules.isSame(key, state[key], value)) state[key] = value;
    }

    snapshotAtom.set({
      given,
      options: resolveOptions(given, previous.options),
      content: previous.content,
      state: isSameShallow(previous.state, state) ? previous.state : Object.freeze(state),
    });

    writeContent(content, "given");
  };

  const disposals = createCleanups();
  const effects: (() => () => void)[] = [];
  const activations = new Set<symbol>();
  let runningEffects = createCleanups();

  const deactivate = (): void => {
    const stopping = runningEffects;
    runningEffects = createCleanups();
    activations.clear();
    stopping.run();
  };

  const timeline: UntypedTimeline = {
    getTracks: () => readTracks(),
    getTrack: (id) => readTracksById().get(id),
    getItems: () => readItems(),
    getItem: (id) => readItemsById().get(id),
    getTrackItems: (trackId) => readItemsByTrack().get(trackId) ?? NO_ITEMS,
    getExtent: registry.getExtent,
    getTimeAdapter: () => readAdapter(),
    getOption: (key) => readOption(key),
    getState: () => readState(),
    getFeatureState: (key) => readStateKey(key),
    setState: (key, updater) => {
      batch(() => {
        // Changes made together build on each other, even those only proposed.
        const reports = running?.reports;
        const current = reports?.has(key) ? reports.get(key) : snapshotAtom.get().state[key];
        const value = functionalUpdate(updater, current);
        if (rules.isSame(key, current, value)) return;

        rules.check(key, value);
        writeState({ [key]: value });
      });
    },
    setOptions: (updater) => {
      batch(() => {
        const before = snapshotAtom.get().given;
        const next: UntypedTimelineOptions = {
          features: before.features,
          ...functionalUpdate<TimelineCoreOptions>(updater, before),
        };
        const listed = Object.values(next.features);
        if (!isSameList(listed, features)) {
          throw new TimelineUsageError(
            "The features of a timeline cannot change: create another timeline instead.",
          );
        }

        const given: UntypedTimelineOptions = Object.freeze({
          ...defaultOptions,
          ...next,
          ...Object.fromEntries(CREATION_OPTIONS.map((key) => [key, initial.given[key]])),
        });

        // Options are often given anew on every render: they stay the same while none changed.
        if (!isSameShallow(given, before)) applyOptions(given);
      });
    },
    update,
    dryRun: (recipe, updateOptions = {}) => {
      const prepared = prepare(recipe, updateOptions);

      return prepared.ok
        ? { ok: true, value: prepared.value, changes: prepared.handle.changes }
        : prepared;
    },
    subscribeUpdates: (listener) => {
      const entry = (made: RecordsUpdate): void => listener(made);
      updateListeners.add(entry);

      return () => {
        updateListeners.delete(entry);
      };
    },
    subscribeRefusals: (listener) => {
      const entry = (refusal: UpdateRefusal): void => listener(refusal);
      refusalListeners.add(entry);

      return () => {
        refusalListeners.delete(entry);
      };
    },
    batch,
    subscribe: (listener) => {
      // Wrapped, so that one function can listen several times.
      const entry = (): void => listener();
      listeners.add(entry);

      return () => {
        listeners.delete(entry);
      };
    },
    hasFeature<Feature extends AnyTimelineFeature>(feature: Feature): this is FeatureApi<Feature> {
      return features.includes(feature);
    },
    activate: () => {
      if (disposed) throw new TimelineUsageError("The timeline is disposed.");

      const activation = Symbol("activation");
      if (activations.size === 0) {
        try {
          for (const effect of effects) runningEffects.add(effect());
        } catch (error) {
          deactivate();
          throw error;
        }
      }
      activations.add(activation);

      return () => {
        if (activations.delete(activation) && activations.size === 0) deactivate();
      };
    },
    dispose: () => {
      if (disposed) return;

      disposed = true;
      disposals.add(deactivate);
      disposals.run();
    },
    isDisposed: () => disposed,
  };

  // Members of the features, in order: each feature sees the members of the features before it.
  try {
    for (const feature of features) {
      const members = feature.createTimeline?.(timeline, {
        onActivate: (effect) => {
          effects.push(effect);
        },
        onDispose: disposals.add,
      });
      addMembers(timeline, feature.name, members ?? {});
    }
  } catch (error) {
    timeline.dispose();
    throw error;
  }

  return Object.freeze(timeline);
};

/**
 * Creates a timeline of the application's records, with features.
 *
 * @typeParam Features - Its features, by name.
 * @param options - Options of the timeline, and of its features.
 * @returns A new timeline. It is independent of any other, and starts nothing outside itself until it
 * is activated.
 * @throws TimelineDataError when the records, or the state it starts with, are refused.
 * @throws TimelineDefinitionError when the features do not fit together.
 *
 * @example
 * ```ts
 * const timeline = createTimeline({
 *   features: standardTimelineFeatures(),
 *   tracks: [{ id: "build", type: "track", data: { label: "Build" } }],
 *   items: [{ id: "compile", type: "interval", trackId: "build", data: { start: 0, end: 20 } }],
 * });
 * ```
 */
export function createTimeline<const Features extends TimelineFeatureMap>(
  options: TimelineOptions<Features>,
): Timeline<Features>;

// The implementation works on untyped records, state and options: the signature above gives the
// timeline its types.
export function createTimeline(options: UntypedTimelineOptions): TimelineCore {
  return createUntypedTimeline(options);
}
