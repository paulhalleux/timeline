import type { ItemTypeDefinition, TrackTypeDefinition } from "./definitions.ts";
import type { AnyTimelineFeature } from "./features.ts";
import type { TimelineItem, TimelineTrack } from "./records.ts";

/** What a feature brings to a timeline, as types. Each one is left out when it brings none. */
export interface FeatureTypes {
  /** State it keeps, by key. */
  readonly state?: object;
  /** Options it reads. They may extend `RecordSlots`. */
  readonly options?: object;
  /** Members it adds to the timeline. They may extend `RecordSlots`. */
  readonly api?: object;
  /** Track records it declares. */
  readonly track?: TimelineTrack;
  /** Item records it declares. */
  readonly item?: TimelineItem;
  /** Members it reads from track type definitions. They may extend `RecordSlots`. */
  readonly trackDefinition?: object;
  /** Members it reads from item type definitions. They may extend `RecordSlots`. */
  readonly itemDefinition?: object;
}

/** Types carried by a feature, or by each feature of a union. */
type TypesOf<Feature> = Feature extends { readonly "~types"?: infer Types }
  ? NonNullable<Types>
  : never;

/** One kind of contribution, of a feature's types or of each of a union. */
type Pick<Types, Key extends keyof FeatureTypes> = Types extends {
  readonly [Member in Key]: infer Value;
}
  ? Value
  : never;

/** Intersection of every member of a union; `object` for an empty union. */
type Merge<Union> = object &
  ([Union] extends [never]
    ? object
    : (Union extends unknown ? (value: Union) => void : never) extends (
          value: infer Intersection,
        ) => void
      ? Intersection
      : never);

/** State the given features keep, merged. */
export type FeatureState<Feature> = Merge<Pick<TypesOf<Feature>, "state">>;

/** Options the given features read, merged. */
export type FeatureOptions<Feature> = Merge<Pick<TypesOf<Feature>, "options">>;

/** Members the given features add to a timeline, merged. */
export type FeatureApi<Feature> = Merge<Pick<TypesOf<Feature>, "api">>;

/** Members the given features read from track type definitions, merged. */
export type FeatureTrackDefinition<Feature> = Merge<Pick<TypesOf<Feature>, "trackDefinition">>;

/** Members the given features read from item type definitions, merged. */
export type FeatureItemDefinition<Feature> = Merge<Pick<TypesOf<Feature>, "itemDefinition">>;

/** Track records the given features declare, as a union. */
export type FeatureTrack<Feature> = Pick<TypesOf<Feature>, "track">;

/** Item records the given features declare, as a union. */
export type FeatureItem<Feature> = Pick<TypesOf<Feature>, "item">;

/** Features of a timeline, by a name the application chooses. */
export type TimelineFeatureMap = Readonly<Record<string, AnyTimelineFeature>>;

/**
 * The definitions of a timeline's types, as a feature reads them.
 *
 * @typeParam TrackMembers - What it reads from a track type definition.
 * @typeParam ItemMembers - What it reads from an item type definition.
 */
export interface DefinitionOptions<
  TrackMembers extends object = object,
  ItemMembers extends object = object,
> {
  /** Track type definitions by type. */
  readonly trackTypes: {
    readonly [type: string]: (TrackTypeDefinition & Partial<TrackMembers>) | undefined;
  };
  /** Item type definitions by type. */
  readonly itemTypes: {
    readonly [type: string]: (ItemTypeDefinition & Partial<ItemMembers>) | undefined;
  };
}
