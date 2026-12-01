import {
  defineModel,
  defineTimelineFeature,
  featureOptions,
  isSameList,
  keepEntries,
  type RecordSlots,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  TimelineUsageError,
  type TimeRange,
} from "../../core/index.ts";
import { getItemExtent } from "../content/content.ts";
import { getLayoutModel, layoutFeature, type LayoutTimeline } from "../layout/layout.ts";
import type { LayoutModel, PlacedItem, TrackRow } from "../layout/types.ts";
import { getTimeScale, viewportFeature, type ViewportTimeline } from "../viewport/viewport.ts";
import { findItem, findVisibleTrack } from "../visibility/visibility.ts";
import { createIntervalIndex, type IntervalIndex } from "./interval-index.ts";

/** Part of an item that can be grabbed: all of it, or one of its ends. */
export type ItemZone = "body" | "start" | "end";

/** What is grabbed. */
export interface ItemGrab {
  readonly item: TimelineItem;
  readonly zone: ItemZone;
  /** Time it is grabbed at. */
  readonly time: number;
}

/** Where what grabbed an item is. */
export interface GesturePoint {
  readonly time: number;
  /** Track it is over, if any. */
  readonly trackId?: string | undefined;
  /** Whether it should go where it is asked exactly, such as with a key held. */
  readonly free?: boolean | undefined;
}

/** What follows something that grabbed an item, until it lets go. */
export interface ItemGesture {
  /**
   * @param point - Where it is.
   */
  update(point: GesturePoint): void;
  /**
   * It let go: what it did is done.
   *
   * @param options - A key, making what those that share it do one step of history.
   */
  end(options?: { readonly mergeKey?: string | undefined }): void;
  /** It gave up: nothing is done. */
  cancel(): void;
}

/**
 * Lets items be grabbed, by pointers or by keys, such as to move them.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface ItemGestureSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param item - An item.
   * @param zone - A part of it.
   * @param timeline - The timeline.
   * @returns Whether it can be grabbed there.
   */
  canGrab(item: TimelineItem, zone: ItemZone, timeline: Timeline): boolean;
  /**
   * @param grab - What is grabbed, where it can be.
   * @param timeline - The timeline.
   * @returns What follows it.
   */
  begin(grab: ItemGrab, timeline: Timeline): ItemGesture;
}

/**
 * Tells what is particular to items, for renderers to show it, such as `"preview"` or `"conflict"`.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface ItemFlagSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns What it tells, by item; nothing of the others.
   * @remarks It must be pure: it is asked again when something it read changes.
   */
  getFlags(timeline: Timeline): ReadonlyMap<string, readonly string[]>;
}

/** Options of {@link viewFeature}. */
export interface ViewOptions {
  /** Height of the rows given above and below those shown, in pixels; 200 by default. */
  readonly rowOverscan?: number | undefined;
  /** Width of the items given before and after the range shown, in pixels; 32 by default. */
  readonly itemOverscan?: number | undefined;
  /** What lets items be grabbed, by an id of its own: the first that can counts. */
  readonly itemGestures?: Readonly<Record<string, ItemGestureSource>> | undefined;
  /** What tells what is particular to items, by an id of its own. */
  readonly itemFlags?: Readonly<Record<string, ItemFlagSource>> | undefined;
}

/** An item as drawn. */
export interface ViewItem {
  readonly id: string;
  readonly item: TimelineItem;
  /** Its extent, with both bounds, whatever is drawn of it. */
  readonly extent: Pick<PlacedItem, "kind" | "start" | "end">;
  /**
   * What of its time is drawn, between `x` and `x + width`: for what is drawn along it, such as a
   * waveform, to draw that part alone.
   */
  readonly drawn: TimeRange;
  readonly role: PlacedItem["role"];
  readonly paintOrder: number;
  readonly lane: number | undefined;
  /** Where what is drawn of it starts, in pixels from the start of the range shown. */
  readonly x: number;
  /** Width of what is drawn of it; 0 for a point. */
  readonly width: number;
  /**
   * Width of what is drawn of it before the range shown, out of sight: where its label starts to stay
   * in sight.
   */
  readonly insetStart: number;
  /** Width of what is drawn of it after the range shown, out of sight. */
  readonly insetEnd: number;
  /** Where it starts in its row. */
  readonly top: number;
  readonly height: number;
  /** Whether it starts before what is drawn of it. */
  readonly clippedStart: boolean;
  /** Whether it ends after what is drawn of it. */
  readonly clippedEnd: boolean;
}

/** Where a track is scrolled to. */
export type ScrollAlignment = "nearest" | "start" | "center" | "end";

/** Members {@link viewFeature} adds to a timeline. */
export interface ViewApi extends RecordSlots {
  /**
   * @returns The rows to draw: those shown, and a few more above and below.
   */
  getViewRows(): readonly TrackRow[];
  /**
   * @param trackId - Track id.
   * @returns The items of the track to draw, in the order they start; none when it is not shown.
   */
  getViewItems(trackId: string): readonly ViewItem[];
  /**
   * Finds the items at a point, for pointers to reach those covered by others.
   *
   * @param time - The time.
   * @param top - How far it is from the top of the first row, in pixels.
   * @param slack - How far from it points are found, in time; 0 by default.
   * @returns The items, the one painted over the others first.
   */
  getItemsAt(time: number, top: number, slack?: number): readonly PlacedItem[];
  /**
   * @param itemId - Item id.
   * @param zone - A part of it.
   * @returns Whether something lets it be grabbed there.
   */
  canGrabItem(itemId: string, zone: ItemZone): boolean;
  /**
   * Grabs an item.
   *
   * @param itemId - Item id.
   * @param zone - The part of it.
   * @param time - Time it is grabbed at.
   * @returns What follows it; `undefined` when nothing lets it be grabbed there.
   */
  grabItem(itemId: string, zone: ItemZone, time: number): ItemGesture | undefined;
  /**
   * @param itemId - Item id.
   * @returns What is particular to it. The same list is returned until it changes.
   */
  getItemFlags(itemId: string): readonly string[];
  /**
   * @param trackId - A track shown, or hidden by one that is.
   * @param align - Where to scroll it; as little as needed by default.
   */
  scrollToTrack(trackId: string, align?: ScrollAlignment): void;
  /**
   * Shows an item: scrolls to its track, or the one standing in for it, and to its time.
   *
   * @param itemId - Item id.
   * @throws TimelineUsageError when there is no such item.
   */
  revealItem(itemId: string): void;
}

/** What views are read from. */
export type ViewTimeline = LayoutTimeline &
  ViewportTimeline &
  TimelineCore<TimelineTrack, TimelineItem, object, ViewOptions>;

const DEFAULT_ROW_OVERSCAN = 200;
const DEFAULT_ITEM_OVERSCAN = 32;

/**
 * @param rows - Rows laid out.
 * @param top - A height, from the top of the first row.
 * @returns Rank of the row there: the first one above it, the last one below.
 */
export const findRowIndex = (rows: readonly TrackRow[], top: number): number => {
  let low = 0;
  let high = rows.length - 1;

  while (low < high) {
    const middle = (low + high + 1) >>> 1;
    if ((rows[middle]?.top ?? Infinity) <= top) low = middle;
    else high = middle - 1;
  }

  return Math.max(0, low);
};

/** Reads the rows to draw. */
const getViewRows = defineModel(
  (timeline: ViewTimeline): readonly TrackRow[] => {
    const { rows } = getLayoutModel(timeline);
    const scrollTop = timeline.getFeatureState("scrollTop");
    const { height } = timeline.getFeatureState("viewportSize");
    const overscan = timeline.getOption("rowOverscan") ?? DEFAULT_ROW_OVERSCAN;

    const first = findRowIndex(rows, scrollTop - overscan);
    const last = findRowIndex(rows, scrollTop + height + overscan);

    return height > 0 ? rows.slice(first, last + 1) : [];
  },
  { isEqual: isSameList },
);

// Rows are kept while nothing in them changes: so are their indexes.
const indexes = new WeakMap<readonly PlacedItem[], IntervalIndex>();

/**
 * @param row - A row.
 * @returns The index of its items.
 */
const getIndex = ({ items }: TrackRow): IntervalIndex => {
  const index = indexes.get(items) ?? createIntervalIndex(items);
  indexes.set(items, index);

  return index;
};

/**
 * Finds the items of a row within a range.
 *
 * @param row - A row.
 * @param range - The range.
 * @returns The items sharing some time with it, and the points within it, in the order they start. It
 * reads those near it alone.
 */
export const findRowItems = (row: TrackRow, { start, end }: TimeRange): readonly PlacedItem[] =>
  getIndex(row).query(start, end);

/** Reads the items to draw of a row, as a function that is the same until they change. */
const getItemReader = defineModel((timeline: ViewTimeline) => {
  const scale = getTimeScale(timeline);
  const overscan = timeline.getOption("itemOverscan") ?? DEFAULT_ITEM_OVERSCAN;
  const known = new WeakMap<readonly PlacedItem[], readonly ViewItem[]>();

  return (row: TrackRow): readonly ViewItem[] => {
    if (scale === undefined) return [];

    const kept = known.get(row.items);
    if (kept !== undefined) return kept;

    const start = scale.toTime(-overscan);
    const end = scale.toTime(scale.width + overscan);
    const items = getIndex(row)
      .query(start, end)
      .map((placed): ViewItem => {
        const drawn = {
          start: Math.max(start, placed.start),
          end: Math.min(end, placed.end),
        };
        const x = scale.toX(drawn.start);
        const width = scale.toX(drawn.end) - x;

        return Object.freeze({
          id: placed.id,
          item: placed.item,
          extent: placed,
          drawn,
          role: placed.role,
          paintOrder: placed.paintOrder,
          lane: placed.lane,
          x,
          width,
          insetStart: Math.min(width, Math.max(0, -x)),
          insetEnd: Math.min(width, Math.max(0, x + width - scale.width)),
          top: placed.top,
          height: placed.height,
          clippedStart: placed.start < start,
          clippedEnd: placed.end > end,
        });
      });
    known.set(row.items, items);

    return items;
  };
});

/**
 * Reads the items to draw of a row.
 *
 * @param timeline - A timeline with {@link viewFeature}.
 * @param row - One of its rows.
 * @returns The items; the same list until they change.
 */
export const getViewItems = (timeline: ViewTimeline, row: TrackRow): readonly ViewItem[] =>
  getItemReader(timeline)(row);

/**
 * Computes how far to scroll to keep rows in place while those above change.
 *
 * @param previous - The layout before.
 * @param next - The layout after.
 * @param scrollTop - How far rows were scrolled.
 * @returns How far to scroll them: the first row shown that is still there stays where it was.
 */
export const anchorScroll = (
  previous: LayoutModel,
  next: LayoutModel,
  scrollTop: number,
): number => {
  if (scrollTop <= 0) return scrollTop;

  for (const row of previous.rows.slice(findRowIndex(previous.rows, scrollTop))) {
    const moved = next.rowsByTrack.get(row.track.id);
    if (moved !== undefined) return Math.max(0, scrollTop + moved.top - row.top);
  }

  return scrollTop;
};

/** Reads what is particular to items. */
const getFlags = defineModel(
  (
    timeline: ViewTimeline,
    previous: ReadonlyMap<string, readonly string[]> | undefined,
  ): ReadonlyMap<string, readonly string[]> => {
    const flags = new Map<string, readonly string[]>();

    for (const source of Object.values(timeline.getOption("itemFlags") ?? {})) {
      for (const [id, told] of source.getFlags(timeline)) {
        flags.set(id, [...new Set([...(flags.get(id) ?? []), ...told])]);
      }
    }

    return keepEntries(previous, flags, isSameList);
  },
);

const NO_FLAGS: readonly string[] = Object.freeze([]);

/** Space left around what is revealed, as a share of the range shown. */
const REVEAL_MARGIN = 0.02;

/**
 * View: the rows and items to draw, whatever draws them.
 *
 * @remarks It only leaves out what is out of sight: what is drawn is laid out with the rest.
 */
export const viewFeature: TimelineFeature<{
  readonly options: ViewOptions;
  readonly api: ViewApi;
}> = defineTimelineFeature({
  name: "view",
  dependencies: [viewportFeature, layoutFeature],
  options: featureOptions<ViewOptions>(),
  createTimeline: (timeline): ViewApi => {
    const findGesture = (item: TimelineItem, zone: ItemZone): ItemGestureSource | undefined =>
      Object.values(timeline.getOption("itemGestures") ?? {}).find((source) =>
        source.canGrab(item, zone, timeline),
      );

    const scrollToTrack = (trackId: string, align: ScrollAlignment = "nearest"): void => {
      const layout = getLayoutModel(timeline);
      const row = layout.rowsByTrack.get(findVisibleTrack(timeline, trackId) ?? trackId);
      if (row === undefined) return;

      const { height } = timeline.getFeatureState("viewportSize");
      const current = timeline.getFeatureState("scrollTop");
      const end = row.top + row.height - height;
      const positions: Readonly<Record<ScrollAlignment, number>> = {
        start: row.top,
        end,
        center: row.top - (height - row.height) / 2,
        nearest: row.top < current ? row.top : Math.max(current, Math.min(end, row.top)),
      };

      timeline.setScrollTop(Math.min(positions[align], Math.max(0, layout.height - height)));
    };

    return {
      getViewRows: () => getViewRows(timeline),
      getViewItems: (trackId) => {
        const row = getLayoutModel(timeline).rowsByTrack.get(trackId);

        return row === undefined ? [] : getViewItems(timeline, row);
      },
      getItemsAt: (time, top, slack = 0) => {
        const { rows } = getLayoutModel(timeline);
        const row = rows[findRowIndex(rows, top)];
        if (row === undefined || top < row.top || top >= row.top + row.height) return [];

        return getIndex(row)
          .query(time - slack, time + slack)
          .filter((item) => {
            const isThere = item.kind === "point" || (item.start <= time && time < item.end);
            const inRow = top - row.top;

            return isThere && inRow >= item.top && inRow < item.top + item.height;
          })
          .toSorted((left, right) => right.paintOrder - left.paintOrder);
      },
      canGrabItem: (itemId, zone) => {
        const item = findItem(timeline, itemId);

        return item !== undefined && findGesture(item, zone) !== undefined;
      },
      grabItem: (itemId, zone, time) => {
        const item = findItem(timeline, itemId);

        return item === undefined
          ? undefined
          : findGesture(item, zone)?.begin({ item, zone, time }, timeline);
      },
      getItemFlags: (itemId) => getFlags(timeline).get(itemId) ?? NO_FLAGS,
      scrollToTrack,
      revealItem: (itemId) => {
        const item = findItem(timeline, itemId);
        if (item === undefined) throw new TimelineUsageError(`There is no item "${itemId}".`);

        const { start, end } = getItemExtent(timeline, item);
        const range = timeline.getFeatureState("range");
        const margin = (range.end - range.start) * REVEAL_MARGIN;

        timeline.batch(() => {
          timeline.revealRange({ start: start - margin, end: end + margin });
          scrollToTrack(item.trackId);
        });
      },
    };
  },
});
