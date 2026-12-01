import type { RecordSlots, ResolvedExtent, TimelineItem, TimelineTrack } from "../../core/index.ts";

/** How what is hidden in a track is shown on it. */
export type AggregationPolicy =
  /** It is not. */
  | { readonly mode: "hidden" }
  /** From the start of the first item to the end of the last. */
  | { readonly mode: "extent" }
  /** What items occupy, and not what is between them. */
  | {
      readonly mode: "union";
      /** Longest time between two items shown as one; 0 by default. */
      readonly gap?: number;
    }
  /** Each item, as on its own track. */
  | { readonly mode: "overlay" }
  /** How many items there are, along time. */
  | {
      readonly mode: "density";
      /** In how many parts of the same length; 64 by default. */
      readonly bins?: number;
    }
  /** Any other way a feature contributes. */
  | {
      readonly mode: "custom";
      /** Id of the strategy, in `aggregationStrategies`. */
      readonly strategy: string;
      /** What the strategy reads. Plain data, compared by content. */
      readonly options?: Readonly<Record<string, unknown>>;
    };

/** Where a summary comes from. */
export interface AggregateSource {
  /** Tracks hidden that hold something of it. */
  readonly tracks: readonly string[];
  /** Items it stands for. */
  readonly items: readonly string[];
}

/** Payload of the `aggregate` type. */
export interface AggregateData {
  /** What made it. */
  readonly mode: string;
  readonly start: number;
  readonly end: number;
  readonly source: AggregateSource;
  /** How many items there are in each part of it, for a density. */
  readonly levels?: readonly number[];
}

/** An item hidden, with the time it takes. */
export interface HiddenItem {
  readonly item: TimelineItem;
  readonly extent: ResolvedExtent;
}

/** What a strategy summarizes. */
export interface AggregateInput<Policy = AggregationPolicy> {
  /** The track shown. */
  readonly track: TimelineTrack;
  /** The items hidden in it, in the order their tracks are presented. Never empty. */
  readonly items: readonly HiddenItem[];
  readonly policy: Policy;
}

/**
 * Summarizes items hidden in a track.
 *
 * @typeParam Policy - What it reads.
 */
export interface AggregationStrategy<Policy = AggregationPolicy> {
  /**
   * @param input - The items.
   * @returns What to show, on the track. Give items ids of their own, that start with that of the track.
   * @remarks It must be pure, and depend on the input alone.
   */
  aggregate(input: AggregateInput<Policy>): readonly TimelineItem[];
}

/** Members aggregation reads from track type definitions. */
export interface AggregationTrackDefinition {
  /** How what is hidden in tracks of the type is shown on them. */
  readonly aggregation?: AggregationPolicy | undefined;
}

/** Options of the aggregation feature. */
export interface AggregationOptions extends RecordSlots {
  /** How what is hidden in a track is shown when nothing else says it; as a union by default. */
  readonly defaultAggregation?: AggregationPolicy | undefined;
  /**
   * @param track - A track.
   * @returns How what is hidden in it is shown, over what its type says.
   */
  getTrackAggregation?(track: this["~track"]): AggregationPolicy | undefined;
  /** Strategies summarizing items, by the mode or the id policies name them with. */
  readonly aggregationStrategies?: Readonly<Record<string, AggregationStrategy>> | undefined;
}
