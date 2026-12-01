import type { StandardSchemaV1 } from "@standard-schema/spec";

import type { TemporalExtent, TimelineItem, TimelineTrack } from "./records.ts";
import type { Resolve } from "./slots.ts";

/**
 * Defines an item type: how its items are interpreted, independently of rendering.
 *
 * @typeParam Data - Payload of items of the type.
 * @remarks Declare one with {@link itemType}. Features add members of their own.
 */
export interface ItemTypeDefinition<Data = unknown> {
  /**
   * Validates the payload of every item of the type.
   *
   * @remarks Any synchronous Standard Schema validator works. It refuses payloads; those it accepts
   * are kept as they are given.
   */
  readonly schema?: StandardSchemaV1<unknown, Data>;
  /**
   * @param item - An item of the type.
   * @returns The time it takes.
   * @remarks It must be pure: the extent is kept while the record stays the same. An item still in
   * progress is open: it never reads a clock.
   */
  getExtent(item: TimelineItem<string, Data>): TemporalExtent;
  /** Carries the payload type; never set. */
  readonly "~data"?: Data;
}

/**
 * Defines a track type.
 *
 * @typeParam Data - Payload of tracks of the type.
 * @remarks Declare one with {@link trackType}. Features add members of their own.
 */
export interface TrackTypeDefinition<Data = unknown> {
  /** Validates the payload of every track of the type; see {@link ItemTypeDefinition.schema}. */
  readonly schema?: StandardSchemaV1<unknown, Data>;
  /** Carries the payload type; never set. */
  readonly "~data"?: Data;
}

/** Item type definitions by type. */
export type ItemTypeDefinitions = Readonly<Record<string, ItemTypeDefinition>>;

/** Track type definitions by type. */
export type TrackTypeDefinitions = Readonly<Record<string, TrackTypeDefinition>>;

/** Payload a definition declares. */
type DefinedData<Definition> = Definition extends { readonly "~data"?: infer Data }
  ? Data
  : unknown;

/**
 * Item records that definitions declare, as a union; `never` without definitions.
 *
 * @typeParam Definitions - Item type definitions by type.
 */
export type DeclaredItems<Definitions> = string extends keyof Definitions
  ? never
  : {
      [Type in keyof Definitions & string]: TimelineItem<Type, DefinedData<Definitions[Type]>>;
    }[keyof Definitions & string];

/**
 * Track records that definitions declare, as a union; `never` without definitions.
 *
 * @typeParam Definitions - Track type definitions by type.
 */
export type DeclaredTracks<Definitions> = string extends keyof Definitions
  ? never
  : {
      [Type in keyof Definitions & string]: TimelineTrack<Type, DefinedData<Definitions[Type]>>;
    }[keyof Definitions & string];

/**
 * Declares an item type.
 *
 * @typeParam Data - Payload of items of the type.
 * @typeParam Members - Members features read, such as `LayoutItemDefinition`.
 * @param definition - The definition, with those members.
 * @returns The definition, carrying the payload type.
 *
 * @example
 * ```ts
 * const recording = itemType<RecordingData>({
 *   getExtent: ({ data }) =>
 *     data.stoppedAt === undefined
 *       ? { kind: "open", start: data.startedAt }
 *       : { kind: "interval", start: data.startedAt, end: data.stoppedAt },
 * });
 * ```
 */
export function itemType<Data, Members extends object = object>(
  definition: ItemTypeDefinition<Data> &
    Resolve<Members, { readonly "~item": TimelineItem<string, Data> }>,
): ItemTypeDefinition<Data>;

export function itemType(definition: ItemTypeDefinition): ItemTypeDefinition {
  return Object.freeze({ ...definition });
}

/**
 * Declares a track type.
 *
 * @typeParam Data - Payload of tracks of the type.
 * @typeParam Members - Members features read, such as `LayoutTrackDefinition`.
 * @param definition - The definition, with those members, if it has any.
 * @returns The definition, carrying the payload type.
 */
export function trackType<Data, Members extends object = object>(
  definition?: TrackTypeDefinition<Data> &
    Resolve<Members, { readonly "~track": TimelineTrack<string, Data> }>,
): TrackTypeDefinition<Data>;

export function trackType(definition: TrackTypeDefinition = {}): TrackTypeDefinition {
  return Object.freeze({ ...definition });
}
