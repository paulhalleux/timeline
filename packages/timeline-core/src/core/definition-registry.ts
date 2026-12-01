import type {
  ItemTypeDefinition,
  ItemTypeDefinitions,
  TrackTypeDefinition,
  TrackTypeDefinitions,
} from "./definitions.ts";
import { DATA_CODES, type Diagnostic } from "./diagnostics.ts";
import { TimelineDataError, TimelineDefinitionError } from "./errors.ts";
import { describeInvalidExtent } from "./extents.ts";
import type { AnyTimelineFeature } from "./features.ts";
import type { TemporalExtent, TimelineItem, TimelineTrack } from "./records.ts";
import { validateWith } from "./schema.ts";

/** The definitions of a timeline's types. */
export interface DefinitionRegistry {
  readonly trackTypes: TrackTypeDefinitions;
  readonly itemTypes: ItemTypeDefinitions;
  /** Tells what is wrong with a track. */
  readonly checkTrack: (track: TimelineTrack) => readonly Diagnostic[];
  /** Tells what is wrong with an item. */
  readonly checkItem: (item: TimelineItem) => readonly Diagnostic[];
  /** Gives the extent of an item; see `ContentReader.getExtent`. */
  readonly getExtent: (item: TimelineItem) => TemporalExtent;
}

/** Members that belong to the feature declaring a type. */
const OWNED_MEMBERS: ReadonlySet<string> = new Set(["schema", "getExtent"]);

/**
 * Merges the types features declare with the members other features, and the application, add to them.
 *
 * @typeParam Definition - The definitions.
 * @param kind - What they define, for messages.
 * @param declarations - The types each feature declares.
 * @param members - The members the application adds, by type.
 * @returns The definitions, by type.
 * @throws TimelineDefinitionError when two features declare a type, or the application configures a
 * type no feature declares, or what its feature alone decides.
 */
const mergeDefinitions = <Definition extends object>(
  kind: string,
  declarations: readonly {
    readonly name: string;
    readonly types: Readonly<Record<string, Definition>> | undefined;
    readonly members: Readonly<Record<string, object | undefined>> | undefined;
  }[],
  members: Readonly<Record<string, object | undefined>>,
): Readonly<Record<string, Definition>> => {
  const definitions = new Map<string, Definition>();
  const owners = new Map<string, string>();

  for (const { name, types } of declarations) {
    for (const [type, definition] of Object.entries(types ?? {})) {
      const owner = owners.get(type);
      if (owner !== undefined) {
        throw new TimelineDefinitionError(
          `Features "${owner}" and "${name}" both declare the ${kind} type "${type}".`,
        );
      }

      owners.set(type, name);
      definitions.set(type, definition);
    }
  }

  const extend = (type: string, added: object, refuses: (member: string) => boolean): void => {
    const definition = definitions.get(type);
    if (definition === undefined) {
      throw new TimelineDefinitionError(`No feature declares the ${kind} type "${type}".`);
    }

    const owned = Object.keys(added).find((member) => OWNED_MEMBERS.has(member));
    if (owned !== undefined) {
      throw new TimelineDefinitionError(
        `"${owned}" of the ${kind} type "${type}" belongs to the feature declaring it.`,
      );
    }

    const taken = Object.keys(added).find((member) => member in definition && refuses(member));
    if (taken !== undefined) {
      throw new TimelineDefinitionError(
        `"${taken}" of the ${kind} type "${type}" is given by two features.`,
      );
    }

    definitions.set(type, Object.freeze({ ...definition, ...added }));
  };

  for (const { members: added = {} } of declarations) {
    for (const [type, given] of Object.entries(added)) {
      if (given !== undefined) extend(type, given, () => true);
    }
  }

  // The application decides over any feature.
  for (const [type, given] of Object.entries(members)) {
    if (given !== undefined) extend(type, given, () => false);
  }

  return Object.freeze(Object.fromEntries(definitions));
};

/**
 * @param kind - What a record is.
 * @param record - The record.
 * @returns The problem of a record whose type no feature declares.
 */
const describeUnknownType = (kind: "track" | "item", record: TimelineTrack): Diagnostic => ({
  code: DATA_CODES.UNKNOWN_TYPE,
  message: `No feature declares the type "${record.type}" of ${kind} "${record.id}".`,
  severity: "error",
  [kind]: record.id,
});

/**
 * @param kind - What a record is.
 * @param record - The record.
 * @param issues - Why its type's schema refuses its payload, if it does.
 * @returns The problem, if any.
 */
const describeIssues = (
  kind: "track" | "item",
  record: TimelineTrack,
  issues: readonly string[],
): readonly Diagnostic[] =>
  issues.length === 0
    ? []
    : [
        {
          code: DATA_CODES.INVALID_DATA,
          message: `The data of ${kind} "${record.id}" is invalid: ${issues.join("; ")}`,
          severity: "error",
          [kind]: record.id,
        },
      ];

/**
 * Collects the definitions of a timeline's types.
 *
 * @param features - Its features.
 * @param options - The members the application adds to them.
 * @returns The definitions, and the checks of records they describe.
 * @throws TimelineDefinitionError when they do not fit together.
 */
export const createDefinitionRegistry = (
  features: readonly AnyTimelineFeature[],
  options: {
    readonly trackTypes?: Readonly<Record<string, object | undefined>> | undefined;
    readonly itemTypes?: Readonly<Record<string, object | undefined>> | undefined;
  },
): DefinitionRegistry => {
  const trackTypes = mergeDefinitions<TrackTypeDefinition>(
    "track",
    features.map(({ name, trackTypes: types, trackTypeMembers }) => ({
      name,
      types,
      members: trackTypeMembers,
    })),
    options.trackTypes ?? {},
  );
  const itemTypes = mergeDefinitions<ItemTypeDefinition>(
    "item",
    features.map(({ name, itemTypes: types, itemTypeMembers }) => ({
      name,
      types,
      members: itemTypeMembers,
    })),
    options.itemTypes ?? {},
  );

  // An extent depends on its record alone, and records are immutable.
  const extents = new WeakMap<TimelineItem, TemporalExtent>();

  const checkExtent = (item: TimelineItem): readonly Diagnostic[] => {
    const definition = itemTypes[item.type];
    if (definition === undefined) return [describeUnknownType("item", item)];

    const extent = definition.getExtent(item);
    const problem = describeInvalidExtent(extent);
    if (problem === undefined) {
      extents.set(item, extent);
      return [];
    }

    return [
      {
        code: DATA_CODES.INVALID_EXTENT,
        message: `The extent of item "${item.id}" ${problem}.`,
        severity: "error",
        item: item.id,
      },
    ];
  };

  return {
    trackTypes,
    itemTypes,
    checkTrack: (track) => {
      const definition = trackTypes[track.type];

      return definition === undefined
        ? [describeUnknownType("track", track)]
        : describeIssues("track", track, validateWith(definition.schema, track.data));
    },
    checkItem: (item) => {
      // The payload first: an extent is only asked of one its type accepts.
      const issues = validateWith(itemTypes[item.type]?.schema, item.data);

      return issues.length > 0 ? describeIssues("item", item, issues) : checkExtent(item);
    },
    getExtent: (item) => {
      const problems = extents.has(item) ? [] : checkExtent(item);
      const extent = extents.get(item);
      if (extent === undefined) throw new TimelineDataError(problems);

      return extent;
    },
  };
};
