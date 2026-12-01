import {
  defineModel,
  defineTimelineFeature,
  type Diagnostic,
  featureOptions,
  groupByTrack,
  isSameList,
  isSameShallow,
  isSameValue,
  keepEntries,
  type Model,
  type RecordSlots,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import {
  contentFeature,
  type ContentOptions,
  getContentModel,
  getPresentedItems,
  getPresentedTracks,
} from "../content/content.ts";

/**
 * Orders tracks, such as depth-first by parent.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TrackOrder<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param tracks - The tracks, as the orders before this one leave them.
   * @param timeline - The timeline.
   * @returns The same tracks, in order.
   * @remarks It must be pure, as all the contracts of this feature: each is asked again when something
   * it read changes.
   */
  arrange(tracks: readonly TimelineTrack[], timeline: Timeline): readonly TimelineTrack[];
}

/**
 * Decides which tracks are shown.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TrackRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param track - A track.
   * @param timeline - The timeline.
   * @returns Whether the rule lets the track be shown. A track is shown when every rule does.
   */
  isVisible(track: TimelineTrack, timeline: Timeline): boolean;
  /**
   * @param track - A track the rule hides.
   * @param timeline - The timeline.
   * @returns The id of the track shown instead, such as the collapsed one holding it; `undefined`, as
   * without it, when none is.
   */
  getStandIn?(track: TimelineTrack, timeline: Timeline): string | undefined;
}

/**
 * Decides which items are shown on the tracks that are.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface ItemRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param item - An item.
   * @param timeline - The timeline.
   * @returns Whether the rule lets the item be shown. An item is shown when every rule does.
   */
  isVisible(item: TimelineItem, timeline: Timeline): boolean;
}

/**
 * Tells how tracks are outlined, and opens and closes them.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TrackOutline<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param trackId - A track.
   * @param timeline - The timeline.
   * @returns How deep it is, 0 at the top; `undefined` when the outline does not know.
   */
  getLevel(trackId: string, timeline: Timeline): number | undefined;
  /**
   * @param trackId - A track.
   * @param timeline - The timeline.
   * @returns Whether it is open; `undefined` when it has nothing to open.
   */
  isOpen(trackId: string, timeline: Timeline): boolean | undefined;
  /**
   * Opens or closes a track.
   *
   * @param trackId - A track that can be.
   * @param open - Whether to open it.
   * @param timeline - The timeline.
   */
  setOpen(trackId: string, open: boolean, timeline: Timeline): void;
}

/**
 * Computes items shown on tracks in place of what is hidden, such as a summary of collapsed ones.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 * @remarks What it computes is laid out and drawn as any item, and is part of no content: it is not
 * selected, nor fit, and no projection is computed from another. Give it ids of its own, such as
 * `"summary:build"`.
 */
export interface ItemProjection<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns The items, on tracks shown.
   * @remarks It must be pure. It reads what is shown before projections with {@link getRuledItems} and
   * {@link getStandInTracks}, never {@link getVisibleItems}, which holds what it computes.
   */
  getItems(timeline: Timeline): readonly TimelineItem[];
}

/** Codes of the problems of what is shown. */
export const VISIBILITY_CODES = {
  /** A projection gives an item with the id of another: the first one counts. */
  DUPLICATE_PROJECTION_ID: "DUPLICATE_PROJECTION_ID",
} as const;

/** Options of {@link visibilityFeature}. */
export interface VisibilityOptions {
  /** Orders of tracks, by an id of their own: the application's, then those features contribute. */
  readonly trackOrders?: Readonly<Record<string, TrackOrder>> | undefined;
  /** Rules deciding which tracks are shown, by an id of their own; every track without them. */
  readonly trackRules?: Readonly<Record<string, TrackRule>> | undefined;
  /** Rules deciding which items are shown, by an id of their own; every item without them. */
  readonly itemRules?: Readonly<Record<string, ItemRule>> | undefined;
  /** Items shown in place of what is hidden, by an id of their own. */
  readonly itemProjections?: Readonly<Record<string, ItemProjection>> | undefined;
  /** How tracks are outlined, by an id of their own: the first that knows a track counts. */
  readonly trackOutlines?: Readonly<Record<string, TrackOutline>> | undefined;
}

/** What renderers show of the outline of a track. */
export interface TrackOutlineState {
  /** How deep it is, 0 at the top. */
  readonly level: number;
  /** Whether it is open; `undefined` when it has nothing to open. */
  readonly open: boolean | undefined;
}

/** Members {@link visibilityFeature} adds to a timeline. */
export interface VisibilityApi extends RecordSlots {
  /**
   * @returns The tracks shown, in order. The same array is returned until they change.
   */
  getVisibleTracks(): readonly this["~track"][];
  /**
   * @param trackId - Track id.
   * @returns The items shown on the track, whatever the range shown. The same array is returned until
   * they change.
   */
  getVisibleItems(trackId: string): readonly this["~item"][];
  /**
   * @param itemId - Id of an item, presented or projected.
   * @returns The item; `undefined` when there is none, or its track is hidden.
   */
  getShownItem(itemId: string): this["~item"] | undefined;
  /**
   * @returns What could not be shown.
   */
  getVisibilityDiagnostics(): readonly Diagnostic[];
  /**
   * @param trackId - Track id.
   * @returns The track itself when shown, else the shown one standing in for it; `undefined` when none
   * does.
   */
  getVisibleTrack(trackId: string): string | undefined;
  /**
   * @param trackId - Track id.
   * @returns How it is outlined.
   */
  getTrackOutline(trackId: string): TrackOutlineState;
  /**
   * Opens or closes a track, when it can be.
   *
   * @param trackId - Track id.
   * @param open - Whether to open it.
   */
  setTrackOpen(trackId: string, open: boolean): void;
}

/** What visibility is read from: any timeline. */
export type VisibilityTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  object,
  ContentOptions & VisibilityOptions
>;

/** Reads the tracks hidden by rules, each with the track shown instead, if any. */
const getHiddenTracks = defineModel(
  (
    timeline: VisibilityTimeline,
    previous: ReadonlyMap<string, string | undefined> | undefined,
  ): ReadonlyMap<string, string | undefined> => {
    const rules = Object.values(timeline.getOption("trackRules") ?? {});
    const hidden = new Map<string, string | undefined>();
    if (rules.length === 0) return hidden;

    for (const track of getPresentedTracks(timeline)) {
      const hiding = rules.filter((rule) => !rule.isVisible(track, timeline));
      if (hiding.length === 0) continue;

      // One that no rule replaces has no stand-in, whatever the others say.
      const standIns = hiding.map((rule) => rule.getStandIn?.(track, timeline));
      hidden.set(track.id, standIns.includes(undefined) ? undefined : standIns[0]);
    }

    return keepEntries(previous, hidden);
  },
);

/** Reads the tracks in order, hidden ones included. */
const getOrderedTracks = defineModel(
  (timeline: VisibilityTimeline) =>
    Object.values(timeline.getOption("trackOrders") ?? {}).reduce(
      (tracks, order) => order.arrange(tracks, timeline),
      getPresentedTracks(timeline),
    ),
  { isEqual: isSameList },
);

/**
 * Reads the tracks a timeline shows.
 *
 * @param timeline - Any timeline, with {@link visibilityFeature} or not.
 * @returns The tracks, in order; the same list until it changes.
 */
export const getVisibleTracks: Model<VisibilityTimeline, readonly TimelineTrack[]> = defineModel(
  (timeline: VisibilityTimeline): readonly TimelineTrack[] => {
    const hidden = getHiddenTracks(timeline);
    const tracks = getOrderedTracks(timeline);

    return hidden.size === 0 ? tracks : tracks.filter(({ id }) => !hidden.has(id));
  },
  { isEqual: isSameList },
);

/**
 * Reads the items that rules let be shown, before projections.
 *
 * @param timeline - Any timeline.
 * @returns The items of each track that has some, hidden or not. Each list is the same until it changes.
 */
export const getRuledItems: Model<
  VisibilityTimeline,
  ReadonlyMap<string, readonly TimelineItem[]>
> = defineModel(
  (
    timeline: VisibilityTimeline,
    previous: ReadonlyMap<string, readonly TimelineItem[]> | undefined,
  ): ReadonlyMap<string, readonly TimelineItem[]> => {
    const rules = Object.values(timeline.getOption("itemRules") ?? {});
    const presented = getPresentedItems(timeline);
    if (rules.length === 0) return presented;

    const ruled = new Map<string, readonly TimelineItem[]>();
    for (const [trackId, items] of presented) {
      ruled.set(
        trackId,
        items.filter((item) => rules.every((rule) => rule.isVisible(item, timeline))),
      );
    }

    return keepEntries(previous, ruled, isSameList);
  },
);

/**
 * Finds the track shown for a track.
 *
 * @param timeline - Any timeline.
 * @param trackId - A track.
 * @returns The track itself when shown, else the shown one standing in for it, if any.
 */
export const findVisibleTrack = (
  timeline: VisibilityTimeline,
  trackId: string,
): string | undefined => {
  const hidden = getHiddenTracks(timeline);
  const visited = new Set<string>();
  let current: string | undefined = trackId;

  while (current !== undefined && hidden.has(current)) {
    // Tracks standing in for each other show none of them.
    if (visited.has(current)) return undefined;

    visited.add(current);
    current = hidden.get(current);
  }

  return current;
};

/**
 * Reads which tracks stand in for hidden ones.
 *
 * @param timeline - Any timeline.
 * @returns The hidden tracks each shown one stands in for, in the order presented, by its id.
 */
export const getStandInTracks: Model<
  VisibilityTimeline,
  ReadonlyMap<string, readonly string[]>
> = defineModel(
  (
    timeline: VisibilityTimeline,
    previous: ReadonlyMap<string, readonly string[]> | undefined,
  ): ReadonlyMap<string, readonly string[]> => {
    const standIns = new Map<string, string[]>();
    if (getHiddenTracks(timeline).size === 0) return standIns;

    for (const { id } of getPresentedTracks(timeline)) {
      const shown = findVisibleTrack(timeline, id);
      if (shown === undefined || shown === id) continue;

      const hidden = standIns.get(shown);
      if (hidden === undefined) standIns.set(shown, [id]);
      else hidden.push(id);
    }

    return keepEntries(previous, standIns, isSameList);
  },
);

/** What projections give. */
interface ProjectionModel {
  readonly itemsById: ReadonlyMap<string, TimelineItem>;
  readonly itemsByTrack: ReadonlyMap<string, readonly TimelineItem[]>;
  readonly diagnostics: readonly Diagnostic[];
}

/** Reads what projections give: an item that holds the same as before is the one from before. */
const getProjections = defineModel(
  (timeline: VisibilityTimeline, previous: ProjectionModel | undefined): ProjectionModel => {
    const presented = getContentModel(timeline).itemsById;
    const itemsById = new Map<string, TimelineItem>();
    const diagnostics: Diagnostic[] = [];

    for (const [id, projection] of Object.entries(timeline.getOption("itemProjections") ?? {})) {
      for (const item of projection.getItems(timeline)) {
        if (presented.has(item.id) || itemsById.has(item.id)) {
          diagnostics.push({
            code: VISIBILITY_CODES.DUPLICATE_PROJECTION_ID,
            message: `Projection "${id}" gives an item with the id "${item.id}", which another has.`,
            severity: "error",
            item: item.id,
          });
          continue;
        }

        const before = previous?.itemsById.get(item.id);
        itemsById.set(item.id, isSameValue(before, item) ? (before ?? item) : item);
      }
    }

    const groups = previous?.itemsByTrack ?? new Map<string, readonly TimelineItem[]>();

    return {
      itemsById: keepEntries(previous?.itemsById, itemsById),
      itemsByTrack: keepEntries(previous?.itemsByTrack, groupByTrack(itemsById.values(), groups)),
      diagnostics,
    };
  },
);

/**
 * Reads the items a timeline shows, whatever the range shown.
 *
 * @param timeline - Any timeline, with {@link visibilityFeature} or not.
 * @returns The items of each track that has some, those projected on it last. Each list is the same
 * until it changes.
 */
export const getVisibleItems: Model<
  VisibilityTimeline,
  ReadonlyMap<string, readonly TimelineItem[]>
> = defineModel(
  (
    timeline: VisibilityTimeline,
    previous: ReadonlyMap<string, readonly TimelineItem[]> | undefined,
  ): ReadonlyMap<string, readonly TimelineItem[]> => {
    const ruled = getRuledItems(timeline);
    const { itemsByTrack } = getProjections(timeline);
    if (itemsByTrack.size === 0) return ruled;

    const visible = new Map(ruled);
    for (const [trackId, projected] of itemsByTrack) {
      visible.set(trackId, [...(ruled.get(trackId) ?? []), ...projected]);
    }

    return keepEntries(previous, visible, isSameList);
  },
);

/**
 * Finds an item, presented or projected.
 *
 * @param timeline - Any timeline.
 * @param itemId - Item id.
 * @returns The item, on a track hidden or not; `undefined` when there is none.
 */
export const findItem = (timeline: VisibilityTimeline, itemId: string): TimelineItem | undefined =>
  getContentModel(timeline).itemsById.get(itemId) ?? getProjections(timeline).itemsById.get(itemId);

/** Reads how the tracks shown are outlined. */
const getOutlines = defineModel(
  (
    timeline: VisibilityTimeline,
    previous: ReadonlyMap<string, TrackOutlineState> | undefined,
  ): ReadonlyMap<string, TrackOutlineState> => {
    const outlines = Object.values(timeline.getOption("trackOutlines") ?? {});
    const states = new Map<string, TrackOutlineState>();

    for (const { id } of getVisibleTracks(timeline)) {
      const known = outlines.find((outline) => outline.getLevel(id, timeline) !== undefined);
      states.set(id, {
        level: known?.getLevel(id, timeline) ?? 0,
        open: known?.isOpen(id, timeline),
      });
    }

    return keepEntries(previous, states, isSameShallow);
  },
);

const UNKNOWN_OUTLINE: TrackOutlineState = Object.freeze({ level: 0, open: undefined });
const NO_ITEMS: readonly TimelineItem[] = Object.freeze([]);

/**
 * Visibility: which tracks and items a timeline shows, and in which order, as the rules features
 * contribute decide.
 *
 * @remarks Layout, navigation and renderers read what is visible, and so follow any feature that hides
 * or orders tracks without knowing it. Hierarchy contributes an order, and expansion a rule and an
 * outline: a feature filtering or grouping tracks does the same.
 *
 * @example
 * ```ts
 * const searchFeature = defineTimelineFeature({
 *   name: "search",
 *   dependencies: [visibilityFeature],
 *   contributions: { itemRules: { search: { isVisible: matchesSearch } } },
 * });
 * ```
 */
export const visibilityFeature: TimelineFeature<{
  readonly options: VisibilityOptions;
  readonly api: VisibilityApi;
}> = defineTimelineFeature({
  name: "visibility",
  dependencies: [contentFeature],
  options: featureOptions<VisibilityOptions>(),
  createTimeline: (timeline): VisibilityApi => ({
    getVisibleTracks: () => getVisibleTracks(timeline),
    getVisibleItems: (trackId) => getVisibleItems(timeline).get(trackId) ?? NO_ITEMS,
    getShownItem: (itemId) => {
      const item = findItem(timeline, itemId);
      if (item === undefined) return undefined;

      const isShown = findVisibleTrack(timeline, item.trackId) === item.trackId;

      return isShown && getVisibleItems(timeline).get(item.trackId)?.includes(item) === true
        ? item
        : undefined;
    },
    getVisibilityDiagnostics: () => getProjections(timeline).diagnostics,
    getVisibleTrack: (trackId) => findVisibleTrack(timeline, trackId),
    getTrackOutline: (trackId) => getOutlines(timeline).get(trackId) ?? UNKNOWN_OUTLINE,
    setTrackOpen: (trackId, open) => {
      const outlines = Object.values(timeline.getOption("trackOutlines") ?? {});
      const known = outlines.find((outline) => outline.isOpen(trackId, timeline) !== undefined);

      known?.setOpen(trackId, open, timeline);
    },
  }),
});
