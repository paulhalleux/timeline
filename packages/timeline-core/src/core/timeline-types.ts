import type { TimelineDraft } from "./draft.ts";
import type {
  DefinitionOptions,
  FeatureApi,
  FeatureItem,
  FeatureItemDefinition,
  FeatureOptions,
  FeatureState,
  FeatureTrack,
  FeatureTrackDefinition,
  TimelineFeatureMap,
} from "./feature-types.ts";
import type { AnyTimelineFeature } from "./features.ts";
import type { TemporalExtent, TimelineItem, TimelineTrack } from "./records.ts";
import type { Resolve } from "./slots.ts";
import type { TimeAdapter } from "./time-adapter.ts";
import type {
  ContentUpdate,
  MutationResult,
  RecordsUpdate,
  UpdateOptions,
  UpdateRefusal,
} from "./updates.ts";
import type { Updater } from "./utils.ts";

/**
 * What both a timeline and a part of one being prepared can be read through.
 *
 * @typeParam Track - Union of the track records.
 * @typeParam Item - Union of the item records.
 */
export interface ContentReader<
  Track extends TimelineTrack = TimelineTrack,
  Item extends TimelineItem = TimelineItem,
> {
  /**
   * @returns Every track, in the order given. The same array is returned until the tracks change.
   */
  getTracks(): readonly Track[];
  /**
   * @param id - Track id.
   * @returns The track, or `undefined` when absent.
   */
  getTrack(id: string): Track | undefined;
  /**
   * @returns Every item, in the order given. The same array is returned until the items change.
   */
  getItems(): readonly Item[];
  /**
   * @param id - Item id.
   * @returns The item, or `undefined` when absent.
   */
  getItem(id: string): Item | undefined;
  /**
   * @param trackId - Track id.
   * @returns The items on the track, in the order given. The same array is returned until they
   * change.
   */
  getTrackItems(trackId: string): readonly Item[];
  /**
   * @param item - An item of one of the timeline's types, whether or not it is one of its items.
   * @returns The time it takes, as its type's definition declares it.
   * @throws TimelineDataError when the type is not defined, or the extent is invalid.
   */
  getExtent(item: TimelineItem): TemporalExtent;
  /**
   * @returns How the timeline's time unit is presented.
   */
  getTimeAdapter(): TimeAdapter;
}

/** Options of any timeline, whatever its features. */
export interface TimelineCoreOptions<
  Track extends TimelineTrack = TimelineTrack,
  Item extends TimelineItem = TimelineItem,
> {
  /** Its tracks, in order. */
  readonly tracks: readonly Track[];
  /** Its items. */
  readonly items: readonly Item[];
  /** How its time unit is presented; plain numbers by default. */
  readonly timeAdapter?: TimeAdapter | undefined;
  /**
   * Who holds the tracks and items: the application, by default, which gives them and is proposed changes
   * of them; or the timeline, which starts with those it is given, and changes them itself. Read once,
   * when the timeline is created.
   */
  readonly contentOwner?: "application" | "timeline" | undefined;
  /**
   * Called with each update of the records: what the timeline made, when it owns them; else what it
   * proposes, which is made when the application gives it back in `tracks` and `items`.
   *
   * @param update - The update, or all those of a batch as one.
   */
  onContentChange?(update: ContentUpdate<Track, Item>): void;
}

/**
 * New options, or a function computing them from the current ones.
 *
 * @typeParam Options - The options.
 */
export type OptionsUpdater<Options> =
  | Options
  | {
      // A method, so that a timeline of typed records fits where any timeline is expected.
      compute(previous: Options): Options;
    }["compute"];

/**
 * What every timeline has, whatever its features: the application's records, the state and options
 * of its features, and subscriptions.
 *
 * @typeParam Track - Union of the track records.
 * @typeParam Item - Union of the item records.
 * @typeParam State - State of its features, by key.
 * @typeParam Options - Options of its features.
 */
export interface TimelineCore<
  Track extends TimelineTrack = TimelineTrack,
  Item extends TimelineItem = TimelineItem,
  State extends object = object,
  Options extends object = object,
> extends ContentReader<Track, Item> {
  /**
   * Reads one option, with the features' defaults and contributions. What reads it is computed again
   * only when that option changes.
   *
   * @param key - Name of the option.
   * @returns Its value.
   */
  getOption<Key extends keyof (Options & DefinitionOptions) & string>(
    key: Key,
  ): (Options & DefinitionOptions)[Key];
  /**
   * @returns The state of the features, by key. What reads it is computed again when any of it
   * changes; see {@link TimelineCore.getFeatureState}.
   */
  getState(): State;
  /**
   * Reads one key of the state. What reads it is computed again only when that key changes.
   *
   * @param key - The key.
   * @returns Its value.
   */
  getFeatureState<Key extends keyof State & string>(key: Key): State[Key];
  /**
   * Changes one key of the state.
   *
   * @param key - The key.
   * @param updater - The new value, or a function computing it from the current one.
   * @throws TimelineDataError when the value is refused.
   * @remarks The application is told by the matching handler, such as `onSelectionChange` for
   * `selection`. When it owns the key, the value is only a proposal: the state changes when the
   * application gives it back in its `state` option.
   */
  setState<Key extends keyof State & string>(key: Key, updater: Updater<State[Key]>): void;
  /**
   * Replaces the options, atomically: when something in them is refused, nothing changes.
   *
   * @param updater - New options, or a function computing them from the current ones as the
   * application gave them, without what features contribute.
   * @throws TimelineDataError when records or state are refused.
   * @throws TimelineDefinitionError when contributions cannot be combined.
   * @throws TimelineUsageError when a key of the state starts or stops being the application's.
   * @remarks What a timeline is created with, its features, the definitions of its types, and the
   * state it starts with, stays as it is.
   */
  setOptions(updater: OptionsUpdater<TimelineCoreOptions<Track, Item> & Partial<Options>>): void;
  /**
   * Changes the records, atomically.
   *
   * @typeParam Result - What the recipe returns.
   * @param recipe - Reads and changes a draft of the records. It must be synchronous.
   * @param options - Options of the update.
   * @returns The recipe's value and the changes, or why the update is refused: nothing it did is then kept.
   * @throws TimelineUsageError when called inside another update, or when the recipe returns a promise.
   * Any other error the recipe throws is rethrown, and the update discarded.
   * @remarks The features' `checkUpdate` hooks read what the recipe leaves. When the application holds
   * the records, the update is only proposed, to `onContentChange`.
   */
  update<Result>(
    recipe: (draft: TimelineDraft<Track, Item>) => Result,
    options?: UpdateOptions,
  ): MutationResult<Result>;
  /**
   * Runs an update without making it, to learn whether it would be accepted, and what it would change.
   *
   * @typeParam Result - What the recipe returns.
   * @param recipe - As for {@link TimelineCore.update}.
   * @param options - As for {@link TimelineCore.update}.
   * @returns The recipe's value and the changes it would make, or why it would be refused.
   */
  dryRun<Result>(
    recipe: (draft: TimelineDraft<Track, Item>) => Result,
    options?: UpdateOptions,
  ): MutationResult<Result>;
  /**
   * Listens to the updates the timeline makes, or proposes to the application holding the records. What
   * the application gives is not among them.
   *
   * @param listener - Called after each update, those of a batch being one.
   * @returns A function that stops listening.
   */
  subscribeUpdates(listener: (update: RecordsUpdate) => void): () => void;
  /**
   * Listens to the updates the timeline refuses, to tell people why. Dry runs are not reported.
   *
   * @param listener - Called after each refused update.
   * @returns A function that stops listening.
   */
  subscribeRefusals(listener: (refusal: UpdateRefusal) => void): () => void;
  /**
   * Makes several changes as one: listeners hear of them once, and none is kept when it throws.
   *
   * @typeParam Result - What it returns.
   * @param change - Makes the changes. It must be synchronous.
   * @returns What it returned.
   */
  batch<Result>(change: () => Result): Result;
  /**
   * Listens to changes of anything: records, options, state.
   *
   * @param listener - Called after each change, outside of it: it can make others. An error it throws
   * does not stop the other listeners; it is rethrown asynchronously.
   * @returns A function that stops listening.
   */
  subscribe(listener: () => void): () => void;
  /**
   * @param feature - A feature.
   * @returns Whether the timeline was created with it; when it was, the timeline has its members.
   */
  hasFeature<Feature extends AnyTimelineFeature>(feature: Feature): this is FeatureApi<Feature>;
  /**
   * Starts the effects of the features, such as listening to a clock.
   *
   * @returns A function that stops them, once every activation is undone.
   */
  activate(): () => void;
  /** Stops the effects and releases what the features hold. It must not be changed afterwards. */
  dispose(): void;
  /**
   * @returns Whether {@link TimelineCore.dispose} was called.
   */
  isDisposed(): boolean;
  /** Carries the record types; never set. */
  readonly "~records"?: { readonly "~track": Track; readonly "~item": Item };
}

/** Track records of a timeline with the given features; any track when they are not known. */
export type TrackOf<Features extends TimelineFeatureMap> = string extends keyof Features
  ? TimelineTrack
  : FeatureTrack<Features[keyof Features]>;

/** Item records of a timeline with the given features; any item when they are not known. */
export type ItemOf<Features extends TimelineFeatureMap> = string extends keyof Features
  ? TimelineItem
  : FeatureItem<Features[keyof Features]>;

/** The records of a timeline with the given features, as slots. */
interface RecordsOf<Features extends TimelineFeatureMap> {
  readonly "~track": TrackOf<Features>;
  readonly "~item": ItemOf<Features>;
}

/** State of a timeline with the given features, by key. */
export type StateOf<Features extends TimelineFeatureMap> = FeatureState<Features[keyof Features]>;

/** Options of the features of a timeline, with its records. */
export type OptionsOf<Features extends TimelineFeatureMap> = Resolve<
  FeatureOptions<Features[keyof Features]>,
  RecordsOf<Features>
>;

/** Members the application adds to the definitions of types, for each type by name. */
interface DefinitionMembers<Features extends TimelineFeatureMap> {
  /**
   * Members features read from the definitions of the features' track types, by type.
   *
   * @remarks They replace members the declaring feature gave; its schema stays.
   */
  readonly trackTypes?: {
    readonly [Type in TrackOf<Features>["type"]]?: Resolve<
      FeatureTrackDefinition<Features[keyof Features]>,
      { readonly "~track": Extract<TrackOf<Features>, { readonly type: Type }> }
    >;
  };
  /** As `trackTypes`, for item types. */
  readonly itemTypes?: {
    readonly [Type in ItemOf<Features>["type"]]?: Resolve<
      FeatureItemDefinition<Features[keyof Features]>,
      { readonly "~item": Extract<ItemOf<Features>, { readonly type: Type }> }
    >;
  };
}

/** Options about the state of a timeline. */
type StateOptions<State> = {
  /** State the timeline starts with, instead of the features' own initial state, by key. */
  readonly initialState?: Partial<State>;
  /**
   * State the application owns, by key: changes of it are only proposed, to the handler of the key.
   * The same keys must be given for as long as the timeline lives.
   */
  readonly state?: Partial<State>;
} & {
  /** Called with each change of the key, or proposal when the application owns it. */
  readonly [Key in keyof State & string as `on${Capitalize<Key>}Change`]?:
    | ((value: State[Key]) => void)
    | undefined;
};

/**
 * Options of a timeline with the given features.
 *
 * @remarks All but `features` is a conditional type so that the compiler resolves it as a whole once
 * it knows the features: it would otherwise look into mapped types too early to type the parameters
 * of callbacks.
 */
export type TimelineOptions<Features extends TimelineFeatureMap> = {
  /**
   * Features of the timeline, by a name the application chooses, each after the features it depends
   * on. Read once, when the timeline is created.
   */
  readonly features: Features;
} & TimelineCoreOptions<TrackOf<Features>, ItemOf<Features>> &
  ([Features] extends [TimelineFeatureMap]
    ? DefinitionMembers<Features> & StateOptions<StateOf<Features>> & OptionsOf<Features>
    : never);

/**
 * A timeline: the core timeline, with the state, options and members its features bring.
 *
 * @typeParam Features - Its features, by name.
 */
export type Timeline<Features extends TimelineFeatureMap = TimelineFeatureMap> = TimelineCore<
  TrackOf<Features>,
  ItemOf<Features>,
  StateOf<Features>,
  OptionsOf<Features> & StateOptions<StateOf<Features>>
> &
  Resolve<FeatureApi<Features[keyof Features]>, RecordsOf<Features>>;

/** Track records of a timeline type. */
export type TimelineTrackOf<Subject> = Subject extends {
  readonly "~records"?: { readonly "~track": infer Track extends TimelineTrack };
}
  ? Track
  : TimelineTrack;

/** Item records of a timeline type. */
export type TimelineItemOf<Subject> = Subject extends {
  readonly "~records"?: { readonly "~item": infer Item extends TimelineItem };
}
  ? Item
  : TimelineItem;
