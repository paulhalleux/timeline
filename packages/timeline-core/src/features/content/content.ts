import {
  coverExtents,
  defineModel,
  defineTimelineFeature,
  type Diagnostic,
  featureOptions,
  groupByTrack,
  isSameList,
  isSameShallow,
  keepEntries,
  type Model,
  type RecordSlots,
  type ResolvedExtent,
  resolveExtent,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  type TimeRange,
} from "../../core/index.ts";

/** Codes of the problems of presented content. */
export const CONTENT_CODES = {
  /** A source gives a record with the id of another: the first one counts. */
  DUPLICATE_SOURCE_ID: "DUPLICATE_SOURCE_ID",
  /** A source gives an item on a track that is not presented. */
  UNKNOWN_SOURCE_TRACK: "UNKNOWN_SOURCE_TRACK",
} as const;

/**
 * Computes tracks presented beside the application's, such as groups.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 * @remarks Computed records are read like any others, of types the timeline defines, and are part of no
 * document: give them ids of their own, such as `"group:video"`.
 */
export interface TrackSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns The tracks, presented after the application's.
   * @remarks It must be pure: it is asked again when something it read changes.
   */
  getTracks(timeline: Timeline): readonly TimelineTrack[];
}

/**
 * Computes items presented beside the application's, such as summaries of collapsed tracks, the
 * occurrences of a recurring one, or the preview of an edit.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface ItemSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns The items, presented after the application's.
   * @remarks It must be pure: it is asked again when something it read changes.
   */
  getItems(timeline: Timeline): readonly TimelineItem[];
}

/**
 * Tells how far open items are known to extend.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface HorizonSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param item - An open item.
   * @param timeline - The timeline.
   * @returns How far it is known to extend; `undefined` when the source does not know.
   */
  getOpenEnd(item: TimelineItem, timeline: Timeline): number | undefined;
}

/**
 * Presents items otherwise than they are, such as where an edit in progress would take them.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface ItemReplacement<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns The item presented for each id: another one for an item that exists, `null` to present none,
   * or one that does not exist.
   * @remarks It must be pure: it is asked again when something it read changes.
   */
  getReplacements(timeline: Timeline): ReadonlyMap<string, TimelineItem | null>;
}

/** Options of {@link contentFeature}. */
export interface ContentOptions extends RecordSlots {
  /** Tracks presented beside the application's, by an id of their own. */
  readonly trackSources?: Readonly<Record<string, TrackSource>> | undefined;
  /** Items presented beside the application's, by an id of their own. */
  readonly itemSources?: Readonly<Record<string, ItemSource>> | undefined;
  /**
   * Items presented otherwise than they are, by an id of their own: the last counts. Those they replace
   * stay selected, and as they are in the timeline.
   */
  readonly itemReplacements?: Readonly<Record<string, ItemReplacement>> | undefined;
  /**
   * How far open items are known to extend, such as the last time observed, by an id of their own: the
   * first that knows counts, then `openEnd`.
   */
  readonly horizonSources?: Readonly<Record<string, HorizonSource>> | undefined;
  /** How far open items are known to extend when no source knows. */
  readonly openEnd?: number | undefined;
}

/** What a timeline presents, before any of it is hidden. */
export interface ContentModel {
  /** Tracks, the application's first. */
  readonly tracks: readonly TimelineTrack[];
  readonly tracksById: ReadonlyMap<string, TimelineTrack>;
  /** Items, the application's first. */
  readonly items: readonly TimelineItem[];
  readonly itemsById: ReadonlyMap<string, TimelineItem>;
  /** Items of each track that has some. Each list is the same one while it holds the same. */
  readonly itemsByTrack: ReadonlyMap<string, readonly TimelineItem[]>;
  /** Source of each computed record, by id. */
  readonly sources: ReadonlyMap<string, string>;
  /** What could not be presented. */
  readonly diagnostics: readonly Diagnostic[];
}

/** Members {@link contentFeature} adds to a timeline. */
export interface ContentApi extends RecordSlots {
  /**
   * @returns What the timeline presents, before any of it is hidden.
   */
  getContentModel(): ContentModel;
  /**
   * @param itemId - Id of a presented item.
   * @returns The time it takes, with both bounds; `undefined` when there is no such item.
   */
  getResolvedExtent(itemId: string): ResolvedExtent | undefined;
  /**
   * @returns The smallest range covering every presented item; `undefined` when there is none. It is
   * empty when they are all at one point.
   */
  getContentExtent(): TimeRange | undefined;
}

/** What presented content is read from: any timeline. */
export type ContentTimeline = TimelineCore<TimelineTrack, TimelineItem, object, ContentOptions>;

/**
 * Adds what sources compute to records.
 *
 * @typeParam Kept - The records.
 * @param stored - The application's records, by id.
 * @param computed - What each source gives, by its id.
 * @param sources - Takes the source of each computed record.
 * @param diagnostics - Takes the problems found.
 * @returns The records, by id.
 */
const addComputed = <Kept extends TimelineTrack>(
  stored: readonly Kept[],
  computed: readonly (readonly [source: string, records: readonly Kept[]])[],
  sources: Map<string, string>,
  diagnostics: Diagnostic[],
): ReadonlyMap<string, Kept> => {
  const byId = new Map(stored.map((record) => [record.id, record]));

  for (const [source, records] of computed) {
    for (const record of records) {
      if (byId.has(record.id)) {
        diagnostics.push({
          code: CONTENT_CODES.DUPLICATE_SOURCE_ID,
          message: `Source "${source}" gives a record with the id "${record.id}", which another has.`,
          severity: "error",
        });
        continue;
      }

      byId.set(record.id, record);
      sources.set(record.id, source);
    }
  }

  return byId;
};

/**
 * Keeps a list that holds the same.
 *
 * @typeParam Entry - Entries.
 * @param previous - A list as it was.
 * @param next - The list computed again.
 * @returns The previous list when it holds the same.
 */
const keepList = <Entry>(
  previous: readonly Entry[] | undefined,
  next: readonly Entry[],
): readonly Entry[] =>
  previous !== undefined && isSameList(previous, next) ? previous : Object.freeze(next);

/** Reads the application's records, and those sources compute. */
const getSourcedContent = defineModel(
  (timeline: ContentTimeline, previous: ContentModel | undefined): ContentModel => {
    const trackSources = Object.entries(timeline.getOption("trackSources") ?? {});
    const itemSources = Object.entries(timeline.getOption("itemSources") ?? {});
    const sources = new Map<string, string>();
    const diagnostics: Diagnostic[] = [];

    const tracksById = addComputed(
      timeline.getTracks(),
      trackSources.map(([id, source]) => [id, source.getTracks(timeline)]),
      sources,
      diagnostics,
    );
    const itemsById = addComputed(
      timeline.getItems(),
      itemSources.map(([id, source]) => [id, source.getItems(timeline)]),
      sources,
      diagnostics,
    );

    const items: TimelineItem[] = [];
    for (const item of itemsById.values()) {
      if (tracksById.has(item.trackId)) {
        items.push(item);
        continue;
      }

      diagnostics.push({
        code: CONTENT_CODES.UNKNOWN_SOURCE_TRACK,
        message: `Item "${item.id}" is on track "${item.trackId}", which is not presented.`,
        severity: "error",
        item: item.id,
      });
    }

    const previousGroups = previous?.itemsByTrack ?? new Map<string, readonly TimelineItem[]>();

    return Object.freeze({
      tracks: keepList(previous?.tracks, [...tracksById.values()]),
      tracksById: keepEntries(previous?.tracksById, tracksById),
      items: keepList(previous?.items, items),
      itemsById: keepEntries(previous?.itemsById, itemsById),
      itemsByTrack: keepEntries(previous?.itemsByTrack, groupByTrack(items, previousGroups)),
      sources: keepEntries(previous?.sources, sources),
      diagnostics: keepList(previous?.diagnostics, diagnostics),
    });
  },
  { isEqual: isSameShallow },
);

/** Reads the items presented otherwise than they are. */
const getReplacements = defineModel(
  (
    timeline: ContentTimeline,
    previous: ReadonlyMap<string, TimelineItem | null> | undefined,
  ): ReadonlyMap<string, TimelineItem | null> => {
    const replacements = new Map<string, TimelineItem | null>();
    for (const source of Object.values(timeline.getOption("itemReplacements") ?? {})) {
      for (const [id, item] of source.getReplacements(timeline)) replacements.set(id, item);
    }

    return keepEntries(previous, replacements);
  },
);

/**
 * Reads what a timeline presents: the application's records, those sources compute, and what replaces
 * some of them.
 *
 * @param timeline - Any timeline, with {@link contentFeature} or not.
 * @returns The content, the same until it changes.
 */
export const getContentModel: Model<ContentTimeline, ContentModel> = defineModel(
  (timeline: ContentTimeline): ContentModel => {
    const content = getSourcedContent(timeline);
    const replacements = getReplacements(timeline);
    if (replacements.size === 0) return content;

    const itemsById = new Map(content.itemsById);
    const changedTracks = new Set<string>();
    for (const [id, item] of replacements) {
      const replaced = itemsById.get(id);
      if (replaced !== undefined) changedTracks.add(replaced.trackId);

      if (item === null || !content.tracksById.has(item.trackId)) itemsById.delete(id);
      else {
        itemsById.set(id, item);
        changedTracks.add(item.trackId);
      }
    }

    // Only the tracks concerned are listed again.
    const items = [...itemsById.values()];
    const itemsByTrack = new Map(content.itemsByTrack);
    const replacing = [...replacements.values()].filter((item) => item !== null);
    for (const trackId of changedTracks) {
      const kept = (content.itemsByTrack.get(trackId) ?? []).filter(
        ({ id }) => !replacements.has(id),
      );
      const arrived = replacing.filter((item) => item.trackId === trackId);
      itemsByTrack.set(trackId, Object.freeze([...kept, ...arrived]));
    }

    return Object.freeze({ ...content, items, itemsById, itemsByTrack });
  },
);

/**
 * Reads the tracks a timeline presents; see {@link getContentModel}.
 *
 * @param timeline - Any timeline.
 * @returns The tracks, the same list until it changes.
 */
export const getPresentedTracks: Model<ContentTimeline, readonly TimelineTrack[]> = defineModel(
  (timeline: ContentTimeline) => getContentModel(timeline).tracks,
);

/**
 * Reads the items a timeline presents; see {@link getContentModel}.
 *
 * @param timeline - Any timeline.
 * @returns The items of each track that has some. Each list is the same until it changes.
 */
export const getPresentedItems: Model<
  ContentTimeline,
  ReadonlyMap<string, readonly TimelineItem[]>
> = defineModel((timeline: ContentTimeline) => getContentModel(timeline).itemsByTrack);

/** Reads what tells how far open items extend. What it tells may change while it stays the same. */
const getHorizon = defineModel((timeline: ContentTimeline) => {
  const sources = Object.values(timeline.getOption("horizonSources") ?? {});
  const openEnd = timeline.getOption("openEnd");

  return (item: TimelineItem): number | undefined => {
    for (const source of sources) {
      const end = source.getOpenEnd(item, timeline);
      if (end !== undefined) return end;
    }

    return openEnd;
  };
});

/**
 * Gives an item both bounds of its extent.
 *
 * @param timeline - Any timeline.
 * @param item - An item of one of its types.
 * @returns The extent; an open one ends where its timeline's horizon is.
 */
export const getItemExtent = (timeline: ContentTimeline, item: TimelineItem): ResolvedExtent => {
  const extent = timeline.getExtent(item);

  // Only open extents read the horizon: what holds finite ones alone is kept when it moves.
  return resolveExtent(extent, extent.kind === "open" ? getHorizon(timeline)(item) : undefined);
};

/**
 * Finds the items in progress.
 *
 * @param timeline - Any timeline.
 * @param items - Items of its types.
 * @returns Those that are open.
 */
export const filterOpenItems = (
  timeline: ContentTimeline,
  items: readonly TimelineItem[],
): readonly TimelineItem[] => items.filter((item) => timeline.getExtent(item).kind === "open");

/**
 * Reads where items in progress are known to extend: what is made of items depends on it, beside them.
 *
 * @param timeline - Any timeline.
 * @param openItems - Items that are open.
 * @returns Where each ends.
 */
export const getOpenEnds = (
  timeline: ContentTimeline,
  openItems: readonly TimelineItem[],
): readonly number[] => openItems.map((item) => getItemExtent(timeline, item).end);

/** Reads the smallest range covering what a timeline presents. */
const getContentExtent = defineModel(
  (timeline: ContentTimeline) =>
    coverExtents(getContentModel(timeline).items.map((item) => getItemExtent(timeline, item))),
  { isEqual: isSameShallow },
);

/**
 * Content: what a timeline presents, the application's records and those features compute from them.
 *
 * @remarks Layout, selection and renderers read presented content, and so follow any feature that
 * computes tracks or items without knowing it. A feature computing some depends on this one, and
 * contributes a {@link TrackSource} or an {@link ItemSource}.
 *
 * @example
 * ```ts
 * const recurrenceFeature = defineTimelineFeature({
 *   name: "recurrence",
 *   dependencies: [contentFeature, bookingsFeature],
 *   contributions: { itemSources: { recurrence: { getItems: getOccurrences } } },
 * });
 * ```
 */
export const contentFeature: TimelineFeature<{
  readonly options: ContentOptions;
  readonly api: ContentApi;
}> = defineTimelineFeature({
  name: "content",
  options: featureOptions<ContentOptions>(),
  createTimeline: (timeline): ContentApi => ({
    getContentModel: () => getContentModel(timeline),
    getResolvedExtent: (itemId) => {
      const item = getContentModel(timeline).itemsById.get(itemId);

      return item === undefined ? undefined : getItemExtent(timeline, item);
    },
    getContentExtent: () => getContentExtent(timeline),
  }),
});
