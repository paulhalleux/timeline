import type {
  Diagnostic,
  RecordSlots,
  TemporalExtent,
  TimelineCore,
  TimelineItem,
  TimelineTrack,
} from "../../core/index.ts";

/** Codes of the problems of layouts. */
export const LAYOUT_CODES = {
  /** A track is laid out with a strategy no feature contributes: its items are overlaid. */
  UNKNOWN_STRATEGY: "UNKNOWN_STRATEGY",
  /** A strategy gave a placement that is not finite, or negative: the item fills the track. */
  INVALID_PLACEMENT: "INVALID_PLACEMENT",
  /** A strategy left an item out: it fills the track. */
  OMITTED_ITEM: "OMITTED_ITEM",
  /** Gaps between lanes left no place for lanes: they were dropped. */
  GAPS_DROPPED: "GAPS_DROPPED",
  /** An item has no lane, or one its track does not have: it is in the first. */
  INVALID_LANE: "INVALID_LANE",
  /** Two items of a fixed lane overlap. */
  LANE_COLLISION: "LANE_COLLISION",
} as const;

/** How items taking the same time share the height of a track. */
export type OverlapPolicy =
  /** Each fills the track, over the others. */
  | { readonly mode: "overlay" }
  /** Each has a lane of a fixed height: the track grows. */
  | {
      readonly mode: "stack";
      /** Height of a lane; that of the track by default. */
      readonly laneHeight?: number;
      readonly laneGap?: number;
    }
  /** Lanes divide the height of the track. */
  | {
      readonly mode: "share";
      /**
       * Whether items have as many lanes as the track needs anywhere (`"track"`, the default), or as
       * those they are connected to by overlaps do (`"component"`).
       */
      readonly allocation?: "track" | "component";
      /** Whether items also take the lanes below theirs that are free for all of their time; not by default. */
      readonly expandIntoFreeLanes?: boolean;
      readonly laneGap?: number;
      /** Least height of a lane. */
      readonly minLaneHeight?: number;
      /** Whether the track grows (`"grow"`, the default) or lanes shrink (`"compress"`) beyond it. */
      readonly overflow?: "compress" | "grow";
    }
  /** Each is lower than the one before it, over it. */
  | {
      readonly mode: "cascade";
      readonly offset: number;
      /** Least height of an item: the track grows beyond it. */
      readonly minItemHeight?: number;
    }
  /** The application says the lane of each. */
  | {
      readonly mode: "fixed";
      readonly laneCount: number;
      readonly laneGap?: number;
      /** Whether items overlapping in a lane are reported; not by default. */
      readonly collision?: "overlay" | "diagnostic";
    }
  /** Any other way a feature contributes. */
  | {
      readonly mode: "custom";
      /** Id of the strategy, in `layoutStrategies`. */
      readonly strategy: string;
      /** What the strategy reads. Plain data, compared by content. */
      readonly options?: Readonly<Record<string, unknown>>;
    };

/** Space around the items of a track, in pixels. */
export interface TrackPadding {
  readonly top: number;
  readonly bottom: number;
}

/** How a track is laid out. */
export interface TrackLayout {
  /** Height asked for, padding included, in pixels. It grows when its items need more. */
  readonly height: number;
  readonly padding: TrackPadding;
  readonly overlap: OverlapPolicy;
}

/** How an item takes part in the layout of its track. */
export interface ItemLayout {
  /**
   * Whether it takes a place among the others (`"normal"`, the default), or fills the track below
   * (`"background"`) or above them (`"foreground"`).
   */
  readonly role: "normal" | "background" | "foreground";
  /** Those of a higher priority are painted over the others; 0 by default. */
  readonly priority: number;
  /** Lane it asks for, if any. */
  readonly lane: number | undefined;
}

/** An item being placed, whatever the range shown. */
export interface LayoutItem extends ItemLayout {
  readonly id: string;
  readonly item: TimelineItem;
  readonly kind: TemporalExtent["kind"];
  readonly start: number;
  readonly end: number;
}

/** Vertical place of an item in its track, below the padding, in pixels. */
export interface LanePlacement {
  readonly top: number;
  readonly height: number;
  readonly lane?: number;
  /** How many lanes it takes, when it is more than one. */
  readonly laneSpan?: number;
}

/** What a strategy makes of the items of a track. */
export interface Arrangement {
  /** Height taken, without padding. */
  readonly height: number;
  /** Place of each item, by id. */
  readonly placements: ReadonlyMap<string, LanePlacement>;
  readonly diagnostics?: readonly Diagnostic[];
}

/** Items to arrange. */
export interface ArrangeInput<Policy = OverlapPolicy> {
  /** Normal intervals, in insertion order: points and other roles are placed apart. */
  readonly items: readonly LayoutItem[];
  /** Height asked for, without padding. */
  readonly height: number;
  readonly policy: Policy;
  readonly track: TimelineTrack;
}

/**
 * Places items overlapping in time.
 *
 * @typeParam Policy - What it reads.
 */
export interface LayoutStrategy<Policy = OverlapPolicy> {
  /**
   * @param input - The items.
   * @returns Their places. It depends on the input alone, and on no range shown: items would jump while
   * panning.
   */
  arrange(input: ArrangeInput<Policy>): Arrangement;
}

/**
 * Decides how tracks are laid out.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TrackLayoutRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param track - A track.
   * @param timeline - The timeline.
   * @param layout - How it is laid out, as its type, the application, and the rules before say.
   * @returns What it decides; nothing when it leaves the track as it is.
   */
  getLayout(
    track: TimelineTrack,
    timeline: Timeline,
    layout: TrackLayout,
  ): Partial<TrackLayout> | undefined;
}

/**
 * Changes the height of tracks, for renderers to offer it.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TrackResizer<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param track - A track.
   * @param timeline - The timeline.
   * @returns Whether it changes the height of the track.
   */
  canResize(track: TimelineTrack, timeline: Timeline): boolean;
  /**
   * @param track - A track whose height it changes.
   * @param height - Height to ask for, in pixels; `undefined` for the one it has without it.
   * @param timeline - The timeline.
   */
  resize(track: TimelineTrack, height: number | undefined, timeline: Timeline): void;
}

/**
 * Decides how items take part in the layout of their track.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface ItemLayoutRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param item - An item.
   * @param timeline - The timeline.
   * @param layout - How it takes part, as its type, the application, and the rules before say.
   * @returns What it decides; nothing when it leaves the item as it is.
   */
  getLayout(
    item: TimelineItem,
    timeline: Timeline,
    layout: ItemLayout,
  ): Partial<ItemLayout> | undefined;
}

/** Orders items painted over each other. */
export interface PaintOrder {
  /**
   * @param left - An item.
   * @param right - Another, of the same role and track.
   * @returns Negative when the first is painted below, positive when above, 0 to let the next order
   * decide.
   */
  compare(left: LayoutItem, right: LayoutItem): number;
}

/** Members layout reads from track type definitions. */
export interface LayoutTrackDefinition {
  /** How tracks of the type are laid out. */
  readonly layout?: Partial<TrackLayout> | undefined;
}

/** Members layout reads from item type definitions. */
export interface LayoutItemDefinition extends RecordSlots {
  /**
   * @param item - An item of the type.
   * @returns How it takes part in the layout of its track.
   */
  getLayout?(item: this["~item"]): Partial<ItemLayout> | undefined;
}

/** Options of the layout feature. */
export interface LayoutOptions extends RecordSlots {
  /** How tracks are laid out when nothing else says it. */
  readonly defaultTrackLayout?: Partial<TrackLayout> | undefined;
  /**
   * @param track - A track.
   * @returns How it is laid out, over what its type says.
   */
  getTrackLayout?(track: this["~track"]): Partial<TrackLayout> | undefined;
  /**
   * @param item - An item.
   * @returns How it takes part in the layout of its track, over what its type says.
   */
  getItemLayout?(item: this["~item"]): Partial<ItemLayout> | undefined;
  /** Rules refining how tracks are laid out, by an id of their own: the last counts. */
  readonly trackLayoutRules?: Readonly<Record<string, TrackLayoutRule>> | undefined;
  /** Rules refining how items are, by an id of their own: the last counts. */
  readonly itemLayoutRules?: Readonly<Record<string, ItemLayoutRule>> | undefined;
  /** What changes the height of tracks, by an id of its own: the first that can counts. */
  readonly trackResizers?: Readonly<Record<string, TrackResizer>> | undefined;
  /** Strategies placing overlapping items, by the mode or the id policies name them with. */
  readonly layoutStrategies?: Readonly<Record<string, LayoutStrategy>> | undefined;
  /**
   * Orders of items painted over each other, by an id of their own: the first that decides counts, then
   * their priority, then the order they are given in.
   */
  readonly paintOrders?: Readonly<Record<string, PaintOrder>> | undefined;
}

/** An item placed in its track. */
export interface PlacedItem extends LanePlacement {
  readonly id: string;
  readonly item: TimelineItem;
  readonly kind: TemporalExtent["kind"];
  readonly start: number;
  readonly end: number;
  readonly role: ItemLayout["role"];
  /** Rank among the items of the track: those of a higher one are painted over the others. */
  readonly paintOrder: number;
}

/** A track laid out. Places are relative to the top of the first track, in pixels. */
export interface TrackRow {
  readonly track: TimelineTrack;
  /** Rank among the tracks shown. */
  readonly index: number;
  readonly top: number;
  /** Height taken, padding included. */
  readonly height: number;
  /** Height asked for. */
  readonly baseHeight: number;
  /** Its items, in insertion order. */
  readonly items: readonly PlacedItem[];
}

/** Every track shown, laid out. */
export interface LayoutModel {
  readonly rows: readonly TrackRow[];
  readonly rowsByTrack: ReadonlyMap<string, TrackRow>;
  readonly height: number;
  readonly diagnostics: readonly Diagnostic[];
}
