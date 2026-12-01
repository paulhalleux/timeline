import type { StandardSchemaV1 } from "@standard-schema/spec";

import type { ContentChange } from "./content.ts";
import type {
  DeclaredItems,
  DeclaredTracks,
  ItemTypeDefinitions,
  TrackTypeDefinitions,
} from "./definitions.ts";
import type { Diagnostic } from "./diagnostics.ts";
import { TimelineDefinitionError } from "./errors.ts";
import type {
  DefinitionOptions,
  FeatureApi,
  FeatureItem,
  FeatureItemDefinition,
  FeatureOptions,
  FeatureState,
  FeatureTrack,
  FeatureTrackDefinition,
  FeatureTypes,
  TimelineFeatureMap,
} from "./feature-types.ts";
import type { TimelineItem, TimelineTrack } from "./records.ts";
import type { AnyRecords, Resolve } from "./slots.ts";
import type { ContentReader, TimelineCore } from "./timeline-types.ts";
import type { UpdateContext } from "./updates.ts";

/**
 * Declares types inference cannot see.
 *
 * @typeParam Declared - The types.
 */
export interface TypeDeclaration<out Declared extends object> {
  /** Carries the types; never set. */
  readonly "~declared"?: Declared;
}

/**
 * Declares the options a feature reads, in {@link defineTimelineFeature}.
 *
 * @typeParam Options - The options. Mark one optional when the feature has a default for it. They
 * may extend `RecordSlots`.
 * @returns A declaration that carries the type and nothing else.
 */
export const featureOptions = <Options extends object>(): TypeDeclaration<Options> =>
  Object.freeze({});

/**
 * Declares the members a feature reads from track or item type definitions, in the
 * `trackDefinition` and `itemDefinition` of {@link defineTimelineFeature}.
 *
 * @typeParam Members - The members. They may extend `RecordSlots`.
 * @returns A declaration that carries the type and nothing else.
 */
export const featureType = <Members extends object>(): TypeDeclaration<Members> =>
  Object.freeze({});

/**
 * How one key of a feature's state behaves.
 *
 * @typeParam Value - The value kept under the key.
 * @typeParam Options - Options the feature sees.
 */
export interface FeatureStateDefinition<Value, Options extends object = object> {
  /**
   * @param reader - The timeline's content.
   * @param options - The timeline's options.
   * @returns The value the key starts with.
   */
  initial(reader: ContentReader, options: Options): Value;
  /**
   * Whether the value says how the content is shown, such as a range or expanded tracks (`"view"`),
   * or only what someone is doing now, such as a selection (`"session"`): what applications save of
   * a timeline is its view.
   */
  readonly scope: "view" | "session";
  /**
   * Checks every value the key is given: the one it starts with, those written, and those the
   * application gives for a key it owns. Any synchronous Standard Schema validator works.
   */
  readonly schema?: StandardSchemaV1<unknown, Value>;
  /**
   * Checks every value as `schema` does, for what needs no validation library.
   *
   * @param value - The value.
   * @returns What is wrong with it, if anything.
   */
  check?(value: NoInfer<Value>): string | undefined;
  /**
   * @param left - A value.
   * @param right - Another.
   * @returns Whether they are the same, so that writing one over the other changes nothing. By
   * default, values are the same when they are one.
   */
  isEqual?(left: NoInfer<Value>, right: NoInfer<Value>): boolean;
  /**
   * Keeps the value in step with the content, such as forgetting what it holds of removed records.
   * It runs as part of the change of content, before anyone hears of it.
   *
   * @param value - The value.
   * @param change - What changed.
   * @returns The value to keep: the same one when nothing in it changes.
   */
  reconcile?(value: NoInfer<Value>, change: ContentChange): NoInfer<Value>;
}

/**
 * Values a feature adds to options of the features it depends on.
 *
 * @typeParam Options - Options of the features depended on.
 * @remarks Only lists and maps by key can be contributed: a list is appended to the list the
 * application gives, and a map is extended with keys it does not have yet. The feature owning the
 * option says what its entries mean, and in which order they count.
 */
export type OptionContributions<Options> = [keyof Options] extends [never]
  ? Readonly<Record<string, never>>
  : { readonly [Key in keyof Options]?: NonNullable<Options[Key]> };

/** What a feature being installed registers with its timeline. */
export interface FeatureContext {
  /**
   * Registers what the feature does outside its timeline, such as listening to a clock.
   *
   * @param effect - Called when the timeline is activated, as when a component showing it is
   * mounted. It returns what to call when it is deactivated.
   */
  readonly onActivate: (effect: () => () => void) => void;
  /**
   * Registers what to release with the timeline.
   *
   * @param cleanup - Called once, when the timeline is disposed, or when a feature listed after fails
   * to be installed. Cleanups run in the reverse of the order they were registered in.
   */
  readonly onDispose: (cleanup: () => void) => void;
}

/** A feature of any types, as feature lists take them and timelines run them. */
export interface AnyTimelineFeature {
  /** Name, for error messages. */
  readonly name: string;
  /** Features that must be listed before this one. */
  readonly dependencies: readonly AnyTimelineFeature[];
  /** Track types it declares. */
  readonly trackTypes?: TrackTypeDefinitions;
  /** Item types it declares. */
  readonly itemTypes?: ItemTypeDefinitions;
  /** Members it adds to track types other features declare. */
  readonly trackTypeMembers?: Readonly<Record<string, object | undefined>>;
  /** Members it adds to item types other features declare. */
  readonly itemTypeMembers?: Readonly<Record<string, object | undefined>>;
  /** Default values of its options. */
  getDefaultOptions?(): object;
  /** Values it adds to the options of the features it depends on. */
  readonly contributions?: object;
  /** Values it adds beside `contributions`, which depend on the options. */
  contributeOptions?(options: object): object;
  /** The state it keeps, by key. */
  readonly state?: Readonly<Record<string, FeatureStateDefinition<unknown>>>;
  /** Checks updates. */
  checkUpdate?(context: UpdateContext, timeline: TimelineCore): readonly Diagnostic[];
  /** Installs it in a timeline. */
  createTimeline?(timeline: TimelineCore, context: FeatureContext): object;
  /** Carries its types; never set. */
  readonly "~types"?: FeatureTypes;
}

/**
 * A capability a timeline can be created with.
 *
 * @typeParam Types - What it brings, as types.
 * @remarks Create one with {@link defineTimelineFeature}.
 */
export interface TimelineFeature<Types extends FeatureTypes = object> extends AnyTimelineFeature {
  /** Carries its types; never set. */
  readonly "~types"?: Types;
}

/**
 * Options a feature's hooks see: its own, those of the features it depends on, and the definitions
 * with the members it reads.
 */
type VisibleOptions<
  Dependencies extends readonly AnyTimelineFeature[],
  Options extends object,
  TrackMembers extends object,
  ItemMembers extends object,
> = Resolve<Options & FeatureOptions<Dependencies[number]>, AnyRecords> &
  DefinitionOptions<Resolve<TrackMembers, AnyRecords>, Resolve<ItemMembers, AnyRecords>>;

/**
 * The timeline a feature's hooks see: the core timeline, its own state and options, and the state,
 * options and members of the features it depends on.
 *
 * @typeParam Dependencies - Features it depends on.
 * @typeParam State - State it keeps.
 * @typeParam Options - Options it reads.
 * @typeParam TrackMembers - Members it reads from track type definitions.
 * @typeParam ItemMembers - Members it reads from item type definitions.
 */
export type FeatureTimeline<
  Dependencies extends readonly AnyTimelineFeature[],
  State extends object = object,
  Options extends object = object,
  TrackMembers extends object = object,
  ItemMembers extends object = object,
> = TimelineCore<
  TimelineTrack,
  TimelineItem,
  State & FeatureState<Dependencies[number]>,
  VisibleOptions<Dependencies, Options, TrackMembers, ItemMembers>
> &
  Resolve<FeatureApi<Dependencies[number]>, AnyRecords>;

/** How to write a feature: every member but `name` is optional. */
export interface TimelineFeatureDefinition<
  Dependencies extends readonly AnyTimelineFeature[],
  State extends object,
  Options extends object,
  Api extends object,
  TrackTypes extends TrackTypeDefinitions,
  ItemTypes extends ItemTypeDefinitions,
  TrackMembers extends object,
  ItemMembers extends object,
> {
  /** Name, unique among the features of a timeline. */
  readonly name: string;
  /**
   * Features this one depends on. A timeline must list them before it; their state, options and
   * members are then typed in its hooks, and it can contribute to their options.
   */
  readonly dependencies?: Dependencies;
  /**
   * Track types it declares, by type.
   *
   * @remarks Two features cannot declare the same type. The application, and features listed after,
   * add members to a declared type with the `trackTypes` option.
   */
  readonly trackTypes?: TrackTypes;
  /** Item types it declares, by type; as `trackTypes`. */
  readonly itemTypes?: ItemTypes;
  /**
   * Members it adds to track types its dependencies declare, such as how they are edited.
   *
   * @remarks A member given by two features is refused; the application can give another one.
   */
  readonly trackTypeMembers?: {
    readonly [Type in FeatureTrack<Dependencies[number]>["type"]]?: Resolve<
      FeatureTrackDefinition<Dependencies[number]>,
      { readonly "~track": Extract<FeatureTrack<Dependencies[number]>, { readonly type: Type }> }
    >;
  };
  /** Members it adds to item types its dependencies declare; as `trackTypeMembers`. */
  readonly itemTypeMembers?: {
    readonly [Type in FeatureItem<Dependencies[number]>["type"]]?: Resolve<
      FeatureItemDefinition<Dependencies[number]>,
      { readonly "~item": Extract<FeatureItem<Dependencies[number]>, { readonly type: Type }> }
    >;
  };
  /** The options it reads; see {@link featureOptions}. */
  readonly options?: TypeDeclaration<Options>;
  /** The members it reads from track type definitions; see {@link featureType}. */
  readonly trackDefinition?: TypeDeclaration<TrackMembers>;
  /** The members it reads from item type definitions; see {@link featureType}. */
  readonly itemDefinition?: TypeDeclaration<ItemMembers>;
  /**
   * @returns Default values of its options; options given to the timeline override them.
   */
  getDefaultOptions?(): Partial<Resolve<Options, AnyRecords>>;
  /**
   * Values it adds to options of the features it depends on, such as a rule to the visibility
   * feature's `trackRules`.
   *
   * @remarks They are the same in every timeline, whatever its options; `contributeOptions` adds
   * those that are not.
   */
  readonly contributions?: OptionContributions<
    Resolve<FeatureOptions<Dependencies[number]>, AnyRecords>
  >;
  /**
   * Adds values that depend on the options, after `contributions`, in the same way.
   *
   * @param options - The options, as the application gives them with the features' defaults, and with
   * what the features listed after this one contribute: its own options are complete.
   * @returns Values to add, by option.
   * @remarks It runs again whenever the options change: give values that do not depend on them as
   * `contributions`.
   */
  contributeOptions?(
    options: Partial<VisibleOptions<Dependencies, Options, TrackMembers, ItemMembers>>,
  ): OptionContributions<Resolve<FeatureOptions<Dependencies[number]>, AnyRecords>>;
  /**
   * The state it keeps, by key. Keys must be unique among the timeline's features.
   *
   * @remarks The application can own any of it: see `TimelineOptions.state`.
   */
  readonly state?: {
    readonly [Key in keyof State]: FeatureStateDefinition<
      State[Key],
      Partial<VisibleOptions<Dependencies, Options, TrackMembers, ItemMembers>>
    >;
  };
  /**
   * Tells what an update may not do, such as reserving what is not available. It runs on every checked
   * update and dry run that changed something.
   *
   * @param context - The update, as it would be made.
   * @param timeline - The timeline, as it is before.
   * @returns Why the update is refused; nothing when it is not.
   * @remarks It must be synchronous, deterministic, and read the update's changes, not every record: the
   * rest was checked when it changed, or given by the application, which the timeline shows as it is.
   */
  checkUpdate?(
    context: UpdateContext,
    timeline: FeatureTimeline<Dependencies, State, Options, TrackMembers, ItemMembers>,
  ): readonly Diagnostic[];
  /**
   * @param timeline - The timeline being created, with the members of the features listed before.
   * @param context - Registers effects and cleanups.
   * @returns Members to add to the timeline. Their names must be unique on it.
   * @remarks It must start nothing outside the timeline, which may be created while rendering:
   * register it with `context.onActivate`.
   */
  createTimeline?(
    timeline: FeatureTimeline<Dependencies, State, Options, TrackMembers, ItemMembers>,
    context: FeatureContext,
  ): Api;
}

/**
 * Defines a feature.
 *
 * @typeParam Dependencies - Features it depends on.
 * @typeParam State - State it keeps, inferred from `state`.
 * @typeParam Options - Options it reads, declared with `options`.
 * @typeParam Api - Members it adds, inferred from `createTimeline`.
 * @typeParam TrackTypes - Track types it declares, inferred from `trackTypes`.
 * @typeParam ItemTypes - Item types it declares, inferred from `itemTypes`.
 * @typeParam TrackMembers - Members it reads from track type definitions.
 * @typeParam ItemMembers - Members it reads from item type definitions.
 * @param definition - The feature.
 * @returns The feature, ready to list in a timeline's features.
 *
 * @example
 * ```ts
 * const mutedFeature = defineTimelineFeature({
 *   name: "muted",
 *   dependencies: [visibilityFeature],
 *   contributions: { trackRules: { muted: { isVisible: (track) => track.type !== "muted" } } },
 * });
 * ```
 */
export const defineTimelineFeature = <
  const Dependencies extends readonly AnyTimelineFeature[] = readonly [],
  State extends object = object,
  Options extends object = object,
  Api extends object = object,
  const TrackTypes extends TrackTypeDefinitions = never,
  const ItemTypes extends ItemTypeDefinitions = never,
  TrackMembers extends object = object,
  ItemMembers extends object = object,
>(
  definition: TimelineFeatureDefinition<
    Dependencies,
    State,
    Options,
    Api,
    TrackTypes,
    ItemTypes,
    TrackMembers,
    ItemMembers
  >,
): TimelineFeature<{
  readonly state: State;
  readonly options: Options;
  readonly api: Api;
  readonly track: DeclaredTracks<TrackTypes>;
  readonly item: DeclaredItems<ItemTypes>;
  readonly trackDefinition: TrackMembers;
  readonly itemDefinition: ItemMembers;
}> =>
  Object.freeze({
    ...definition,
    dependencies: Object.freeze([...(definition.dependencies ?? [])]),
  });

/**
 * Lists the features of a timeline, keeping their types.
 *
 * @typeParam Features - Features by name.
 * @param features - Features by a name the application chooses, each after the features it depends
 * on.
 * @returns The same features.
 */
export const timelineFeatures = <const Features extends TimelineFeatureMap>(
  features: Features,
): Features => features;

/**
 * Checks the features of a timeline, and lists them in order.
 *
 * @param features - Features by name.
 * @returns The features, in the order listed.
 * @throws TimelineDefinitionError when a feature is listed twice, two have the same name, or a
 * dependency is missing or listed after the feature depending on it.
 */
export const resolveFeatures = (features: TimelineFeatureMap): readonly AnyTimelineFeature[] => {
  const ordered: AnyTimelineFeature[] = [];

  for (const feature of Object.values(features)) {
    if (ordered.includes(feature)) {
      throw new TimelineDefinitionError(`Feature "${feature.name}" is listed twice.`);
    }

    if (ordered.some((listed) => listed.name === feature.name)) {
      throw new TimelineDefinitionError(`Two features are named "${feature.name}".`);
    }

    for (const dependency of feature.dependencies) {
      if (ordered.includes(dependency)) continue;

      const isListed = Object.values(features).includes(dependency);
      throw new TimelineDefinitionError(
        `Feature "${feature.name}" depends on feature "${dependency.name}", which must be listed before it: it is ${isListed ? "listed after" : "not listed"}.`,
      );
    }

    ordered.push(feature);
  }

  return Object.freeze(ordered);
};

/**
 * Merges the default options of features.
 *
 * @param features - The features.
 * @returns The defaults, by option.
 * @throws TimelineDefinitionError when two features give a default of the same option.
 */
export const collectDefaultOptions = (
  features: readonly AnyTimelineFeature[],
): Readonly<Record<string, unknown>> => {
  const defaults = new Map<string, { readonly owner: string; readonly value: unknown }>();

  for (const feature of features) {
    const values: Readonly<Record<string, unknown>> = { ...feature.getDefaultOptions?.() };

    for (const [option, value] of Object.entries(values)) {
      const owner = defaults.get(option)?.owner;
      if (owner !== undefined) {
        throw new TimelineDefinitionError(
          `Features "${owner}" and "${feature.name}" both give a default of option "${option}".`,
        );
      }

      defaults.set(option, { owner: feature.name, value });
    }
  }

  return Object.fromEntries([...defaults].map(([option, { value }]) => [option, value]));
};
