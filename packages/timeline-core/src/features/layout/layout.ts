import {
  defineModel,
  defineTimelineFeature,
  type Diagnostic,
  featureOptions,
  featureType,
  isSameList,
  isSameShallow,
  isSameValue,
  type DefinitionOptions,
  type Model,
  type Resolve,
  type AnyRecords,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  type RecordSlots,
} from "../../core/index.ts";
import {
  type ContentOptions,
  filterOpenItems,
  getItemExtent,
  getOpenEnds,
} from "../content/content.ts";
import {
  getVisibleItems,
  getVisibleTracks,
  visibilityFeature,
  type VisibilityOptions,
} from "../visibility/visibility.ts";
import {
  cascadeStrategy,
  fixedStrategy,
  overlayStrategy,
  shareStrategy,
  stackStrategy,
} from "./strategies.ts";
import {
  type Arrangement,
  type ItemLayout,
  LAYOUT_CODES,
  type LanePlacement,
  type LayoutItem,
  type LayoutItemDefinition,
  type LayoutModel,
  type LayoutOptions,
  type LayoutStrategy,
  type LayoutTrackDefinition,
  type PaintOrder,
  type PlacedItem,
  type TrackLayout,
  type TrackResizer,
  type TrackRow,
} from "./types.ts";

/** Members {@link layoutFeature} adds to a timeline. */
export interface LayoutApi extends RecordSlots {
  /**
   * @returns Every track shown, laid out, whatever the range shown. The same model is returned until it
   * changes.
   */
  getLayoutModel(): LayoutModel;
  /**
   * @param trackId - Track id.
   * @returns The track laid out; `undefined` when it is not shown.
   */
  getTrackRow(trackId: string): TrackRow | undefined;
  /**
   * @param trackId - Track id.
   * @returns Whether something changes its height; see {@link TrackResizer}.
   */
  canResizeTrack(trackId: string): boolean;
  /**
   * Changes the height of a track, when something does.
   *
   * @param trackId - Track id.
   * @param height - Height to ask for, in pixels; `undefined` for the one it has without it.
   */
  resizeTrack(trackId: string, height: number | undefined): void;
}

/** What layouts are read from. */
export type LayoutTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  object,
  ContentOptions &
    VisibilityOptions &
    Resolve<LayoutOptions, AnyRecords> &
    DefinitionOptions<LayoutTrackDefinition, Resolve<LayoutItemDefinition, AnyRecords>>
>;

const DEFAULT_TRACK_LAYOUT: TrackLayout = Object.freeze({
  height: 32,
  padding: Object.freeze({ top: 0, bottom: 0 }),
  overlap: Object.freeze({ mode: "stack" }),
});

const DEFAULT_ITEM_LAYOUT: ItemLayout = Object.freeze({
  role: "normal",
  priority: 0,
  lane: undefined,
});

/** What is kept of a track between two layouts of it. */
interface LaidOutTrack {
  /** What its items were read from. */
  readonly sources: readonly unknown[];
  /** Those of its items that are open. */
  readonly openItems: readonly TimelineItem[];
  readonly items: readonly LayoutItem[];
  /** What they were placed by. */
  readonly layout: TrackLayout;
  readonly strategy: LayoutStrategy | undefined;
  readonly orders: readonly PaintOrder[];
  /** Height taken, padding included. */
  readonly height: number;
  readonly placed: readonly PlacedItem[];
  readonly diagnostics: readonly Diagnostic[];
}

/** A layout, with what makes the next one cheaper. */
interface LayoutState {
  readonly tracks: ReadonlyMap<string, LaidOutTrack>;
  readonly model: LayoutModel;
}

/** Reads how items take part in the layout of their track. */
const getItemReader = defineModel((timeline: LayoutTimeline) => {
  const definitions = timeline.getOption("itemTypes");
  const rules = Object.values(timeline.getOption("itemLayoutRules") ?? {});
  const getItemLayout = timeline.getOption("getItemLayout");

  return (item: TimelineItem): LayoutItem => {
    const { kind, start, end } = getItemExtent(timeline, item);
    const given: ItemLayout = {
      ...DEFAULT_ITEM_LAYOUT,
      ...definitions[item.type]?.getLayout?.(item),
      ...getItemLayout?.(item),
    };
    const layout = rules.reduce(
      (refined, rule) => ({ ...refined, ...rule.getLayout(item, timeline, refined) }),
      given,
    );

    return { ...layout, id: item.id, item, kind, start, end };
  };
});

/**
 * Reads how an item takes part in the layout of its track.
 *
 * @param timeline - A timeline with {@link layoutFeature}.
 * @param item - An item of one of its types.
 * @returns What its type, the rules and the application say.
 */
export const getLayoutItem = (timeline: LayoutTimeline, item: TimelineItem): LayoutItem =>
  getItemReader(timeline)(item);

/** Reads how tracks are laid out. */
const getTrackReader = defineModel((timeline: LayoutTimeline) => {
  const definitions = timeline.getOption("trackTypes");
  const rules = Object.values(timeline.getOption("trackLayoutRules") ?? {});
  const defaults = { ...DEFAULT_TRACK_LAYOUT, ...timeline.getOption("defaultTrackLayout") };
  const getTrackLayout = timeline.getOption("getTrackLayout");

  return (track: TimelineTrack): TrackLayout => {
    const given: TrackLayout = {
      ...defaults,
      ...definitions[track.type]?.layout,
      ...getTrackLayout?.(track),
    };

    return rules.reduce(
      (refined, rule) => ({ ...refined, ...rule.getLayout(track, timeline, refined) }),
      given,
    );
  };
});

const ROLE_RANKS: Readonly<Record<ItemLayout["role"], number>> = {
  background: 0,
  normal: 1,
  foreground: 2,
};

/**
 * Ranks items by what is painted over what.
 *
 * @param items - The items of a track, in insertion order.
 * @param orders - Orders deciding first.
 * @returns Rank of each item, by id.
 */
const rankItems = (
  items: readonly LayoutItem[],
  orders: readonly PaintOrder[],
): ReadonlyMap<string, number> => {
  const compare = (left: LayoutItem, right: LayoutItem): number => {
    if (left.role !== right.role) return ROLE_RANKS[left.role] - ROLE_RANKS[right.role];

    for (const order of orders) {
      const decided = order.compare(left, right);
      if (decided !== 0) return decided;
    }

    return left.priority - right.priority;
  };

  // The sort is stable: ties keep the insertion order.
  return new Map(items.toSorted(compare).map(({ id }, rank) => [id, rank]));
};

/**
 * @param length - A position or a height.
 * @returns Whether it can be drawn.
 */
const isLength = (length: number): boolean => Number.isFinite(length) && length >= 0;

/**
 * @param code - A code of {@link LAYOUT_CODES}.
 * @param track - The track concerned.
 * @param message - What is wrong.
 * @param item - The item concerned, if one is.
 * @returns The problem.
 */
const describe = (
  code: string,
  track: TimelineTrack,
  message: string,
  item?: string,
): Diagnostic => ({
  code,
  message,
  severity: "warning",
  track: track.id,
  ...(item === undefined ? {} : { item }),
});

/**
 * Places the items of a track.
 *
 * @param track - The track.
 * @param items - Its items, in insertion order.
 * @param layout - How it is laid out.
 * @param strategy - What places overlapping items; overlaid without it.
 * @param orders - Orders of items painted over each other.
 * @returns Height taken, the items placed, and the problems found.
 */
const placeItems = (
  track: TimelineTrack,
  items: readonly LayoutItem[],
  layout: TrackLayout,
  strategy: LayoutStrategy | undefined,
  orders: readonly PaintOrder[],
): Pick<LaidOutTrack, "height" | "placed" | "diagnostics"> => {
  const { padding, overlap } = layout;
  const asked = Math.max(0, layout.height - padding.top - padding.bottom);
  // Points take no time, and other roles no place: none of them counts as overlapping.
  const normal = items.filter(({ kind, role }) => kind !== "point" && role === "normal");
  const diagnostics: Diagnostic[] = [];

  if (strategy === undefined) {
    const id = overlap.mode === "custom" ? overlap.strategy : overlap.mode;
    diagnostics.push(
      describe(LAYOUT_CODES.UNKNOWN_STRATEGY, track, `No layout strategy has the id "${id}".`),
    );
  }

  const arrangement: Arrangement =
    strategy?.arrange({ items: normal, height: asked, policy: overlap, track }) ??
    overlayStrategy.arrange({ items: normal, height: asked, policy: { mode: "overlay" }, track });
  const height = isLength(arrangement.height) ? arrangement.height : asked;
  diagnostics.push(...(arrangement.diagnostics ?? []));

  const place = ({ id, kind, role }: LayoutItem): LanePlacement => {
    // A point stays in the first lanes, next to the header, when the track grows.
    if (kind === "point" && role === "normal") return { top: 0, height: asked };
    if (role !== "normal") return { top: 0, height };

    const placement = arrangement.placements.get(id);
    if (placement !== undefined && isLength(placement.top) && isLength(placement.height)) {
      return placement;
    }

    diagnostics.push(
      placement === undefined
        ? describe(LAYOUT_CODES.OMITTED_ITEM, track, `Item "${id}" has no place.`, id)
        : describe(
            LAYOUT_CODES.INVALID_PLACEMENT,
            track,
            `The place of item "${id}" cannot be drawn.`,
            id,
          ),
    );

    return { top: 0, height };
  };

  const ranks = rankItems(items, orders);
  const placed = items.map((item): PlacedItem => {
    const placement = place(item);

    return Object.freeze({
      ...placement,
      top: padding.top + placement.top,
      id: item.id,
      item: item.item,
      kind: item.kind,
      start: item.start,
      end: item.end,
      role: item.role,
      paintOrder: ranks.get(item.id) ?? 0,
    });
  });

  return {
    height: height + padding.top + padding.bottom,
    placed: Object.freeze(placed),
    diagnostics: Object.freeze(diagnostics),
  };
};

const NO_ITEMS: readonly TimelineItem[] = Object.freeze([]);

/**
 * Lays out a track, reusing what it can of its last layout.
 *
 * @param timeline - The timeline.
 * @param track - The track.
 * @param previous - Its last layout.
 * @returns The layout: the last one when nothing it was made from changed.
 */
const layOutTrack = (
  timeline: LayoutTimeline,
  track: TimelineTrack,
  previous: LaidOutTrack | undefined,
): LaidOutTrack => {
  const visible = getVisibleItems(timeline).get(track.id) ?? NO_ITEMS;
  const readItem = getItemReader(timeline);
  const openItems =
    previous?.sources[0] === visible ? previous.openItems : filterOpenItems(timeline, visible);
  const sources = [visible, readItem, ...getOpenEnds(timeline, openItems)];
  const isUnread = previous === undefined || !isSameList(previous.sources, sources);

  const readItems = isUnread ? visible.map(readItem) : previous.items;
  const items =
    previous !== undefined && isSameValue(previous.items, readItems) ? previous.items : readItems;

  const layout = getTrackReader(timeline)(track);
  const { overlap } = layout;
  const strategies = timeline.getOption("layoutStrategies") ?? {};
  const strategy = strategies[overlap.mode === "custom" ? overlap.strategy : overlap.mode];
  const orders = Object.values(timeline.getOption("paintOrders") ?? {});

  if (
    previous !== undefined &&
    previous.items === items &&
    previous.strategy === strategy &&
    isSameValue(previous.layout, layout) &&
    isSameList(previous.orders, orders)
  ) {
    return isUnread ? { ...previous, sources, openItems } : previous;
  }

  return {
    sources,
    openItems,
    items,
    layout,
    strategy,
    orders,
    ...placeItems(track, items, layout, strategy, orders),
  };
};

/** Lays out every track shown. */
const getLayoutState = defineModel(
  (timeline: LayoutTimeline, previous: LayoutState | undefined): LayoutState => {
    const tracks = new Map<string, LaidOutTrack>();
    const rows: TrackRow[] = [];
    const diagnostics: Diagnostic[] = [];
    let top = 0;

    for (const [index, track] of getVisibleTracks(timeline).entries()) {
      const laidOut = layOutTrack(timeline, track, previous?.tracks.get(track.id));
      tracks.set(track.id, laidOut);
      diagnostics.push(...laidOut.diagnostics);

      const row: TrackRow = Object.freeze({
        track,
        index,
        top,
        height: laidOut.height,
        baseHeight: laidOut.layout.height,
        items: laidOut.placed,
      });
      const before = previous?.model.rowsByTrack.get(track.id);
      rows.push(before !== undefined && isSameShallow(before, row) ? before : row);
      top += laidOut.height;
    }

    const isSame =
      previous !== undefined &&
      isSameList(previous.model.rows, rows) &&
      isSameList(previous.model.diagnostics, diagnostics);

    return {
      tracks,
      model: isSame
        ? previous.model
        : Object.freeze({
            rows: Object.freeze(rows),
            rowsByTrack: new Map(rows.map((row) => [row.track.id, row])),
            height: top,
            diagnostics: Object.freeze(diagnostics),
          }),
    };
  },
);

/**
 * Reads the layout of the tracks a timeline shows.
 *
 * @param timeline - A timeline with {@link layoutFeature}.
 * @returns The layout, whatever the range shown; the same one until it changes.
 */
export const getLayoutModel: Model<LayoutTimeline, LayoutModel> = defineModel(
  (timeline: LayoutTimeline) => getLayoutState(timeline).model,
);

/**
 * Layout: the height of tracks, and the vertical place of their items.
 *
 * @remarks It knows no way of placing overlapping items: strategies are contributed, the built-in ones
 * by {@link standardLayoutsFeature}. It reads no range: nothing moves between lanes while panning.
 */
export const layoutFeature: TimelineFeature<{
  readonly options: LayoutOptions;
  readonly api: LayoutApi;
  readonly trackDefinition: LayoutTrackDefinition;
  readonly itemDefinition: LayoutItemDefinition;
}> = defineTimelineFeature({
  name: "layout",
  dependencies: [visibilityFeature],
  options: featureOptions<LayoutOptions>(),
  trackDefinition: featureType<LayoutTrackDefinition>(),
  itemDefinition: featureType<LayoutItemDefinition>(),
  createTimeline: (timeline): LayoutApi => {
    const findResizer = (track: TimelineTrack): TrackResizer | undefined =>
      Object.values(timeline.getOption("trackResizers") ?? {}).find((resizer) =>
        resizer.canResize(track, timeline),
      );

    return {
      getLayoutModel: () => getLayoutModel(timeline),
      getTrackRow: (trackId) => getLayoutModel(timeline).rowsByTrack.get(trackId),
      canResizeTrack: (trackId) => {
        const row = getLayoutModel(timeline).rowsByTrack.get(trackId);

        return row !== undefined && findResizer(row.track) !== undefined;
      },
      resizeTrack: (trackId, height) => {
        const track = getLayoutModel(timeline).rowsByTrack.get(trackId)?.track;
        if (track !== undefined) findResizer(track)?.resize(track, height, timeline);
      },
    };
  },
});

/** Contributes the built-in strategies: overlay, stack, share, cascade, and fixed lanes. */
export const standardLayoutsFeature: TimelineFeature = defineTimelineFeature({
  name: "standardLayouts",
  dependencies: [layoutFeature],
  contributions: {
    layoutStrategies: {
      overlay: overlayStrategy,
      stack: stackStrategy,
      share: shareStrategy,
      cascade: cascadeStrategy,
      fixed: fixedStrategy,
    },
  },
});
