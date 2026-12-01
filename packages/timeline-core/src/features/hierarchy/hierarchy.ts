import {
  type AnyRecords,
  defineModel,
  defineTimelineFeature,
  type Diagnostic,
  featureOptions,
  isSameValue,
  type Model,
  type RecordSlots,
  type Resolve,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import { type ContentOptions, getPresentedTracks } from "../content/content.ts";
import { type TrackOrder, visibilityFeature } from "../visibility/visibility.ts";

/** Codes of the problems of hierarchies. */
export const HIERARCHY_CODES = {
  /** A track is nested in one that does not exist. */
  UNKNOWN_PARENT: "UNKNOWN_PARENT",
  /** A track is nested in itself, through others or not. */
  PARENT_CYCLE: "PARENT_CYCLE",
} as const;

/**
 * Nests tracks in others, such as in groups.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TrackParentSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param track - A track.
   * @param timeline - The timeline.
   * @returns The id of the track it is nested in; `undefined` when the source does not nest it.
   */
  getParent(track: TimelineTrack, timeline: Timeline): string | undefined;
}

/** Options of {@link hierarchyFeature}. */
export interface HierarchyOptions extends RecordSlots {
  /**
   * @param track - A track.
   * @returns The id of the track it is nested in, if any. Without it, none is nested.
   */
  getTrackParent?(track: this["~track"]): string | undefined;
  /** What nests the tracks the application does not, by an id of its own: the first that does counts. */
  readonly trackParents?: Readonly<Record<string, TrackParentSource>> | undefined;
}

/** How tracks are nested, whether or not they are shown. */
export interface HierarchyModel {
  /** Parent of each nested track, by id. */
  readonly parents: ReadonlyMap<string, string>;
  /** Children of each track that has some, in order, by id. */
  readonly children: ReadonlyMap<string, readonly string[]>;
  /** How deep each track is nested, 0 for a root, by id. */
  readonly depths: ReadonlyMap<string, number>;
  /** What is wrong with the parents given: the tracks concerned are roots. */
  readonly diagnostics: readonly Diagnostic[];
}

/** Members {@link hierarchyFeature} adds to a timeline. */
export interface HierarchyApi {
  /**
   * @returns How tracks are nested. The same model is returned until it changes.
   */
  getHierarchy(): HierarchyModel;
  /**
   * @param trackId - Track id.
   * @returns Id of the track it is nested in, if any.
   */
  getTrackParentId(trackId: string): string | undefined;
  /**
   * @param trackId - Track id.
   * @returns Ids of the tracks nested in it, in order.
   */
  getTrackChildIds(trackId: string): readonly string[];
  /**
   * @param trackId - Track id.
   * @returns Ids of the tracks it is nested in, the nearest first.
   */
  getTrackAncestorIds(trackId: string): readonly string[];
  /**
   * @param trackId - Track id.
   * @returns How deep it is nested; 0 for a root, or a track that does not exist.
   */
  getTrackDepth(trackId: string): number;
}

/** What hierarchies are read from. */
export type HierarchyTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  object,
  ContentOptions & Resolve<HierarchyOptions, AnyRecords>
>;

/** Reads the parent given for each track: the same list while callbacks give the same ones. */
const getGivenParents = defineModel(
  (timeline: HierarchyTimeline): readonly (readonly [id: string, parent: string | undefined])[] => {
    const getParent = timeline.getOption("getTrackParent");
    const sources = Object.values(timeline.getOption("trackParents") ?? {});

    return getPresentedTracks(timeline).map((track) => {
      const given = getParent?.(track);
      if (given !== undefined) return [track.id, given];

      const parents = sources.map((source) => source.getParent(track, timeline));

      return [track.id, parents.find((parent) => parent !== undefined)];
    });
  },
  { isEqual: isSameValue },
);

/**
 * Keeps the parents that nest tracks in others, and not in themselves.
 *
 * @param given - The parent given for each track.
 * @param diagnostics - Takes the problems found.
 * @returns The parent of each nested track.
 */
const resolveParents = (
  given: readonly (readonly [id: string, parent: string | undefined])[],
  diagnostics: Diagnostic[],
): ReadonlyMap<string, string> => {
  const ids = new Set(given.map(([id]) => id));
  const parents = new Map<string, string>();

  for (const [id, parent] of given) {
    if (parent === undefined) continue;

    if (ids.has(parent)) parents.set(id, parent);
    else {
      diagnostics.push({
        code: HIERARCHY_CODES.UNKNOWN_PARENT,
        message: `Track "${id}" is nested in "${parent}", which does not exist.`,
        severity: "warning",
        track: id,
      });
    }
  }

  // Every track of a cycle becomes a root, so that the result does not depend on their order.
  const settled = new Set<string>();
  for (const id of ids) {
    const path: string[] = [];
    let current: string | undefined = id;
    while (current !== undefined && !settled.has(current) && !path.includes(current)) {
      path.push(current);
      current = parents.get(current);
    }

    const start = current === undefined ? -1 : path.indexOf(current);
    const cycle = start === -1 ? [] : path.slice(start);
    for (const member of cycle) {
      parents.delete(member);
      diagnostics.push({
        code: HIERARCHY_CODES.PARENT_CYCLE,
        message: `Track "${member}" is nested in itself.`,
        severity: "warning",
        track: member,
      });
    }

    for (const member of path) settled.add(member);
  }

  return parents;
};

/**
 * Reads how the tracks of a timeline are nested.
 *
 * @param timeline - A timeline with {@link hierarchyFeature}.
 * @returns The hierarchy; the same one until it changes.
 */
export const getHierarchy: Model<HierarchyTimeline, HierarchyModel> = defineModel(
  (timeline: HierarchyTimeline): HierarchyModel => {
    const given = getGivenParents(timeline);
    const diagnostics: Diagnostic[] = [];
    const parents = resolveParents(given, diagnostics);

    const children = new Map<string, string[]>();
    for (const [id] of given) {
      const parent = parents.get(id);
      if (parent === undefined) continue;

      const siblings = children.get(parent);
      if (siblings === undefined) children.set(parent, [id]);
      else siblings.push(id);
    }

    const depths = new Map<string, number>();
    const pending = given.flatMap(([id]) => (parents.has(id) ? [] : [{ id, depth: 0 }]));
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      const { id, depth } = next;
      depths.set(id, depth);
      for (const child of children.get(id) ?? []) pending.push({ id: child, depth: depth + 1 });
    }

    return Object.freeze({ parents, children, depths, diagnostics: Object.freeze(diagnostics) });
  },
);

/**
 * Finds the tracks a track is nested in.
 *
 * @param hierarchy - A hierarchy.
 * @param trackId - A track.
 * @returns Their ids, the nearest first.
 */
export const getAncestorIds = ({ parents }: HierarchyModel, trackId: string): readonly string[] => {
  const ancestors: string[] = [];
  for (let id = parents.get(trackId); id !== undefined; id = parents.get(id)) ancestors.push(id);

  return ancestors;
};

/**
 * Orders tracks depth-first, siblings as they are.
 *
 * @param tracks - Tracks; one whose parent is not among them goes under its nearest ancestor that is.
 * @param hierarchy - How they are nested.
 * @returns The tracks in order.
 */
const arrangeDepthFirst = (
  tracks: readonly TimelineTrack[],
  hierarchy: HierarchyModel,
): readonly TimelineTrack[] => {
  if (hierarchy.parents.size === 0) return tracks;

  const present = new Set(tracks.map(({ id }) => id));
  const children = new Map<string | undefined, TimelineTrack[]>();
  for (const track of tracks) {
    const parent = getAncestorIds(hierarchy, track.id).find((id) => present.has(id));
    const siblings = children.get(parent);
    if (siblings === undefined) children.set(parent, [track]);
    else siblings.push(track);
  }

  const ordered: TimelineTrack[] = [];
  const pending = (children.get(undefined) ?? []).toReversed();
  for (let track = pending.pop(); track !== undefined; track = pending.pop()) {
    ordered.push(track);
    pending.push(...(children.get(track.id) ?? []).toReversed());
  }

  return ordered;
};

/** Shows tracks after the one they are nested in. */
const depthFirstOrder: TrackOrder<HierarchyTimeline> = {
  arrange: (tracks, timeline) => arrangeDepthFirst(tracks, getHierarchy(timeline)),
};

const NO_IDS: readonly string[] = Object.freeze([]);

/** Hierarchy: tracks nested in others, shown after the one they are nested in. */
export const hierarchyFeature: TimelineFeature<{
  readonly options: HierarchyOptions;
  readonly api: HierarchyApi;
}> = defineTimelineFeature({
  name: "hierarchy",
  dependencies: [visibilityFeature],
  options: featureOptions<HierarchyOptions>(),
  contributions: { trackOrders: { hierarchy: depthFirstOrder } },
  createTimeline: (timeline): HierarchyApi => ({
    getHierarchy: () => getHierarchy(timeline),
    getTrackParentId: (trackId) => getHierarchy(timeline).parents.get(trackId),
    getTrackChildIds: (trackId) => getHierarchy(timeline).children.get(trackId) ?? NO_IDS,
    getTrackAncestorIds: (trackId) => getAncestorIds(getHierarchy(timeline), trackId),
    getTrackDepth: (trackId) => getHierarchy(timeline).depths.get(trackId) ?? 0,
  }),
});
